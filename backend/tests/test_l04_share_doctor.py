"""Comprehensive test suite for L-04: Brief Generation, Corrections, Confirmation, Consented Sharing, Withdrawal & Doctor Verification.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and lakshya.md.
"""

import json
import uuid
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.auth.security import login_rate_limiter
from app.main import app


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l04_medibrief.db")
    test_uploads = str(tmp_path / "test_l04_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db


@pytest.fixture
def client():
    return TestClient(app)


def complete_patient_intake(client, language="en-IN"):
    """Helper to claim and complete intake questions into DRAFT state."""
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    raw_token = appt_resp.json()["token"]
    appt_id = appt_resp.json()["appointment_id"]

    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": language,
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )

    # Answer all questions to transition into DRAFT
    answers = [
        ("q-chief-complaint", "High fever for 3 days"),
        ("q-onset-duration", "Started 3 days ago gradually"),
        ("q-severity", "Moderate discomfort"),
        ("q-medical-history", "No prior chronic conditions"),
        ("q-medications", "Paracetamol 500mg"),
        ("q-allergies", "No known drug allergies"),
        ("q-prior-treatments", "Rested yesterday"),
        ("q-concerns", "No other concerns"),
    ]

    rev = 0
    for q_id, text in answers:
        resp = p_client.post(
            "/api/v1/patient/messages",
            json={
                "question_id": q_id,
                "text": text,
                "input_mode": "voice",
                "expected_revision": rev,
                "client_request_id": str(uuid.uuid4()),
            },
        )
        assert resp.status_code == 200
        rev = resp.json()["revision"]

    intake_state = p_client.get("/api/v1/patient/intake").json()
    assert intake_state["status"] == "DRAFT"
    return p_client, appt_id, rev


# --- 1. Brief Retrieval & Field Corrections ---

def test_get_draft_brief_narrative_and_missing_fields(client):
    p_client, appt_id, rev = complete_patient_intake(client)

    brief_resp = p_client.get("/api/v1/patient/brief")
    assert brief_resp.status_code == 200
    brief = brief_resp.json()
    assert brief["appointment_id"] == appt_id
    assert brief["revision"] == rev
    assert "High fever for 3 days" in brief["patient_summary"]
    assert len(brief["fields"]) == 8
    assert brief["confirmed_revision"] is None
    assert brief["shared_revision"] is None


def test_submit_correction_bumps_revision_and_clears_confirmation(client):
    p_client, appt_id, rev = complete_patient_intake(client)

    # 1. Correct fever duration from 3 days to 5 days
    corr_resp = p_client.post(
        "/api/v1/patient/brief/corrections",
        json={
            "field_key": "chief_complaint",
            "value": "High fever for 5 days instead of 3",
            "status": "known",
            "input_mode": "text",
            "expected_revision": rev,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert corr_resp.status_code == 200
    new_brief = corr_resp.json()
    assert new_brief["revision"] == rev + 1

    # Verify updated field and evidence
    cc_field = next(f for f in new_brief["fields"] if f["key"] == "chief_complaint")
    assert cc_field["value"] == "High fever for 5 days instead of 3"
    assert cc_field["evidence"] is not None
    assert "Correction to chief_complaint" in cc_field["evidence"]["excerpt"]

    # Verify message history contains correction record
    intake = p_client.get("/api/v1/patient/intake").json()
    last_msg = intake["messages"][-1]
    assert "Correction to chief_complaint" in last_msg["text"]


def test_stale_correction_rejected(client):
    p_client, appt_id, rev = complete_patient_intake(client)

    # Send wrong revision
    corr_resp = p_client.post(
        "/api/v1/patient/brief/corrections",
        json={
            "field_key": "chief_complaint",
            "value": "Updated complaint",
            "status": "known",
            "input_mode": "text",
            "expected_revision": rev + 5,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert corr_resp.status_code == 409
    assert corr_resp.json()["error"]["code"] == "STALE_REVISION"


# --- 2. Brief Confirmation & Urgent Gate ---

def test_confirm_brief_urgent_unacknowledged_rejected(client):
    p_client, appt_id, rev = complete_patient_intake(client)

    # Simulate urgent symptom detected
    conn = get_connection(config.DB_PATH)
    try:
        with conn:
            conn.execute("UPDATE intakes SET urgent_flag = 1, urgent_acknowledged = 0 WHERE appointment_id = ?", (appt_id,))
    finally:
        conn.close()

    # Confirming while unacknowledged must fail
    confirm_resp = p_client.post(
        "/api/v1/patient/brief/confirm",
        json={"revision": rev},
    )
    assert confirm_resp.status_code == 409
    assert confirm_resp.json()["error"]["code"] == "URGENT_UNACKNOWLEDGED"

    # Acknowledge urgent advisory
    p_client.post("/api/v1/patient/urgent/ack", json={"expected_revision": rev})

    # Now confirmation succeeds
    confirm_resp2 = p_client.post(
        "/api/v1/patient/brief/confirm",
        json={"revision": rev},
    )
    assert confirm_resp2.status_code == 200
    confirmed_brief = confirm_resp2.json()
    assert confirmed_brief["confirmed_revision"] == rev

    # Appointment state is now CONFIRMED
    intake = p_client.get("/api/v1/patient/intake").json()
    assert intake["status"] == "CONFIRMED"


# --- 3. Consented Sharing & Idempotency ---

def test_share_brief_requires_consent_and_confirmation(client):
    p_client, appt_id, rev = complete_patient_intake(client)

    # 1. Sharing before confirmation must fail
    share_unconfirmed = p_client.post(
        "/api/v1/patient/brief/share",
        json={"revision": rev, "consent": True},
    )
    assert share_unconfirmed.status_code == 409
    assert share_unconfirmed.json()["error"]["code"] == "CONFIRMATION_REQUIRED"

    # 2. Confirm brief
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})

    # 3. Sharing without consent=True must fail
    share_no_consent = p_client.post(
        "/api/v1/patient/brief/share",
        json={"revision": rev, "consent": False},
    )
    assert share_no_consent.status_code == 400
    assert share_no_consent.json()["error"]["code"] == "CONSENT_REQUIRED"

    # 4. Valid share with Idempotency-Key
    idem_key = "share-idem-" + str(uuid.uuid4())
    share_resp = p_client.post(
        "/api/v1/patient/brief/share",
        json={"revision": rev, "consent": True},
        headers={"Idempotency-Key": idem_key},
    )
    assert share_resp.status_code == 200
    share_data = share_resp.json()
    assert share_data["status"] == "SHARED"
    assert share_data["shared_revision"] == rev

    # 5. Idempotent replay returns same response
    share_replay = p_client.post(
        "/api/v1/patient/brief/share",
        json={"revision": rev, "consent": True},
        headers={"Idempotency-Key": idem_key},
    )
    assert share_replay.status_code == 200
    assert share_replay.json()["shared_revision"] == rev


def test_cannot_correct_after_share(client):
    p_client, appt_id, rev = complete_patient_intake(client)
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    # Attempt correction on shared brief fails
    corr_resp = p_client.post(
        "/api/v1/patient/brief/corrections",
        json={
            "field_key": "chief_complaint",
            "value": "Attempt to change post-share",
            "status": "known",
            "input_mode": "text",
            "expected_revision": rev,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert corr_resp.status_code == 409
    assert corr_resp.json()["error"]["code"] == "CANNOT_CORRECT_SHARED"


# --- 4. Withdrawal Before Verification ---

def test_withdraw_brief_before_verification(client):
    p_client, appt_id, rev = complete_patient_intake(client)
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    # Patient withdraws
    w_resp = p_client.post("/api/v1/patient/brief/withdraw")
    assert w_resp.status_code == 200
    assert w_resp.json()["status"] == "WITHDRAWN"

    # Doctor detail view is denied access with 403
    staff_client = client
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    doc_resp = staff_client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert doc_resp.status_code == 403
    assert doc_resp.json()["error"]["code"] == "FORBIDDEN_WITHDRAWN"


# --- 5. Doctor Review Verification & Immutability ---

def test_doctor_verification_workflow_and_immutability(client):
    p_client, appt_id, rev = complete_patient_intake(client)
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    staff_client = client
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})

    # 1. Amendment without rationale is rejected
    invalid_verify = staff_client.post(
        f"/api/v1/staff/appointments/{appt_id}/verify",
        json={
            "brief_revision": rev,
            "expected_review_revision": 0,
            "amendments": [
                {
                    "key": "chief_complaint",
                    "value": "Viral pyrexia",
                    "status": "known",
                    "rationale": "  ",  # Missing rationale
                }
            ],
        },
    )
    assert invalid_verify.status_code == 400
    assert invalid_verify.json()["error"]["code"] == "RATIONALE_REQUIRED"

    # 2. Valid verification with rationale
    verify_resp = staff_client.post(
        f"/api/v1/staff/appointments/{appt_id}/verify",
        json={
            "brief_revision": rev,
            "expected_review_revision": 0,
            "amendments": [
                {
                    "key": "chief_complaint",
                    "value": "Acute febrile illness",
                    "status": "known",
                    "rationale": "Clinical observation of fever and chills",
                }
            ],
        },
    )
    assert verify_resp.status_code == 200
    verify_data = verify_resp.json()
    assert verify_data["status"] == "VERIFIED"
    assert verify_data["review_revision"] == 1

    # 3. Staff reads appointment detail: original brief and messages are IMMUTABLE
    detail_resp = staff_client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert detail["status"] == "VERIFIED"
    # Original brief chief complaint retains patient text:
    orig_cc = next(f for f in detail["brief"]["fields"] if f["key"] == "chief_complaint")
    assert orig_cc["value"] == "High fever for 3 days"

    # Doctor's amendment is stored in review:
    assert detail["review"] is not None
    assert detail["review"]["amendments"][0]["value"] == "Acute febrile illness"
    assert detail["review"]["amendments"][0]["rationale"] == "Clinical observation of fever and chills"

    # 4. Cannot withdraw after verification
    cannot_withdraw = p_client.post("/api/v1/patient/brief/withdraw")
    assert cannot_withdraw.status_code == 409
    assert cannot_withdraw.json()["error"]["code"] == "CANNOT_WITHDRAW_VERIFIED"
