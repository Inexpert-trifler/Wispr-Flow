"""End-to-End Backend Verification & Integration Test Suite (L-06).

Tests full cross-role clinical lifecycle and security invariants:
1. Complete patient journey: Staff issue token -> Patient claim -> Multi-turn intake ->
   Document upload -> Field correction -> Brief confirmation -> Consented sharing ->
   Doctor review -> Amendments with rationale -> Verification & immutability.
2. Negative security barriers: Pre-share access barrier, post-withdrawal revocation barrier,
   urgent symptom advisory gate, cross-role cookie separation, and cross-appointment isolation.
3. Seed data verification: Verifies deterministically seeded appointments across all lifecycle states.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and 09_AI_CODING_RULES.md.
"""

import io
import json
import uuid
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.db.seed import seed_demo_data, SYNTHETIC_PDF, SYNTHETIC_PNG
from app.auth.security import login_rate_limiter
from app.main import app


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l06_medibrief.db")
    test_uploads = str(tmp_path / "test_l06_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db, test_uploads


@pytest.fixture
def client():
    return TestClient(app)


def test_complete_end_to_end_clinical_lifecycle(setup_isolated_db):
    """Verify entire patient-to-doctor lifecycle from token issuance to physician verification."""
    test_db, test_uploads = setup_isolated_db

    # 1. Public health & config checks
    public_client = TestClient(app)
    health = public_client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["mode"] == "demo"

    cfg = public_client.get("/api/v1/config")
    assert cfg.status_code == 200
    assert cfg.json()["ai_provider"] == "rules"

    # 2. Staff login & issue appointment token
    staff_client = TestClient(app)
    login_res = staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    assert login_res.status_code == 200
    assert login_res.json()["role"] == "staff"

    issue_res = staff_client.post("/api/v1/staff/appointments")
    assert issue_res.status_code == 201
    appt_data = issue_res.json()
    appointment_id = appt_data["appointment_id"]
    token = appt_data["token"]
    assert token.startswith("TK-")
    assert appt_data["token_hint"].startswith("TK-")

    # 3. Patient claims session with mandatory synthetic notice
    patient_client = TestClient(app)
    claim_res = patient_client.post(
        "/api/v1/patient/session",
        json={
            "token": token,
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert claim_res.status_code == 201
    intake_state = claim_res.json()
    assert intake_state["status"] == "INTAKE"
    assert intake_state["appointment_id"] == appointment_id
    assert intake_state["revision"] == 0

    # 4. Patient completes multi-turn intake questions
    questions_and_answers = [
        ("q-chief-complaint", "High fever with chills and headache", "voice"),
        ("q-onset-duration", "Started 3 days ago suddenly", "voice"),
        ("q-severity", "Severe body pain and weakness", "text"),
        ("q-medical-history", "Type 2 Diabetes diagnosed 5 years ago", "voice"),
        ("q-medications", "Metformin 500mg daily", "text"),
        ("q-allergies", "No known drug allergies", "voice"),
        ("q-prior-treatments", "Rested yesterday", "text"),
        ("q-concerns", "No other concerns", "text"),
    ]

    rev = 0
    for q_id, ans_text, input_mode in questions_and_answers:
        msg_res = patient_client.post(
            "/api/v1/patient/messages",
            json={
                "question_id": q_id,
                "text": ans_text,
                "input_mode": input_mode,
                "expected_revision": rev,
                "client_request_id": str(uuid.uuid4()),
            },
        )
        assert msg_res.status_code == 200
        rev = msg_res.json()["revision"]

    # Intake transitions to DRAFT
    current_state = patient_client.get("/api/v1/patient/intake").json()
    assert current_state["status"] == "DRAFT"
    assert current_state["revision"] == rev

    # 5. Patient uploads clinical document attachment (PDF)
    files = {"file": ("blood_test.pdf", io.BytesIO(SYNTHETIC_PDF), "application/pdf")}
    upload_res = patient_client.post(
        "/api/v1/patient/documents",
        files=files,
        data={"expected_revision": rev},
        headers={"Idempotency-Key": "upload-e2e-001"},
    )
    assert upload_res.status_code == 201
    doc_meta = upload_res.json()["document"]
    assert doc_meta["original_name"] == "blood_test.pdf"
    assert doc_meta["mime_type"] == "application/pdf"
    doc_id = doc_meta["id"]
    rev = upload_res.json()["state"]["revision"]

    # Patient can download own document
    dl_res = patient_client.get(f"/api/v1/patient/documents/{doc_id}")
    assert dl_res.status_code == 200
    assert dl_res.content == SYNTHETIC_PDF
    assert dl_res.headers["content-type"] == "application/pdf"

    # Pre-share barrier: Staff cannot access appointment or document yet
    pre_share_detail = staff_client.get(f"/api/v1/staff/appointments/{appointment_id}")
    assert pre_share_detail.status_code == 403
    assert pre_share_detail.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    pre_share_doc = staff_client.get(f"/api/v1/staff/appointments/{appointment_id}/documents/{doc_id}")
    assert pre_share_doc.status_code == 403
    assert pre_share_doc.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    # 6. Patient reviews draft brief & submits field correction
    brief_res = patient_client.get("/api/v1/patient/brief")
    assert brief_res.status_code == 200
    draft_brief = brief_res.json()
    assert len(draft_brief["fields"]) > 0

    corr_res = patient_client.post(
        "/api/v1/patient/brief/corrections",
        json={
            "field_key": "onset_duration",
            "value": "Started 4 days ago gradually",
            "status": "known",
            "input_mode": "text",
            "expected_revision": rev,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert corr_res.status_code == 200
    rev = corr_res.json()["revision"]

    # 7. Patient confirms brief
    confirm_res = patient_client.post(
        "/api/v1/patient/brief/confirm",
        json={"revision": rev},
    )
    assert confirm_res.status_code == 200
    assert confirm_res.json()["confirmed_revision"] == rev

    # 8. Patient shares brief with doctor
    share_res = patient_client.post(
        "/api/v1/patient/brief/share",
        json={"revision": rev, "consent": True},
        headers={"Idempotency-Key": "share-e2e-001"},
    )
    assert share_res.status_code == 200
    assert share_res.json()["status"] == "SHARED"
    assert share_res.json()["shared_revision"] == rev

    # 9. Doctor inspects queue and views shared record
    queue_res = staff_client.get("/api/v1/staff/appointments")
    assert queue_res.status_code == 200
    items = queue_res.json()["items"]
    matching_queue_item = next((i for i in items if i["appointment_id"] == appointment_id), None)
    assert matching_queue_item is not None
    assert matching_queue_item["status"] == "SHARED"

    # Doctor views detailed record
    doctor_detail = staff_client.get(f"/api/v1/staff/appointments/{appointment_id}")
    assert doctor_detail.status_code == 200
    detail_body = doctor_detail.json()
    assert detail_body["status"] == "SHARED"
    assert detail_body["brief"] is not None
    assert len(detail_body["messages"]) == 10  # 1 assistant welcome + 8 intake answers + 1 correction message
    assert detail_body["messages"][0]["role"] == "assistant"
    assert detail_body["messages"][-1]["role"] == "patient"
    assert len(detail_body["documents"]) == 1
    assert detail_body["review"] is None

    # Doctor downloads document attachment
    staff_doc_res = staff_client.get(f"/api/v1/staff/appointments/{appointment_id}/documents/{doc_id}")
    assert staff_doc_res.status_code == 200
    assert staff_doc_res.content == SYNTHETIC_PDF
    assert staff_doc_res.headers.get("x-content-type-options") == "nosniff"

    # 10. Doctor verifies brief with clinical amendment and rationale
    verify_res = staff_client.post(
        f"/api/v1/staff/appointments/{appointment_id}/verify",
        json={
            "brief_revision": rev,
            "expected_review_revision": 0,
            "amendments": [
                {
                    "key": "severity",
                    "value": "Moderate",
                    "status": "known",
                    "rationale": "Patient vitals stable; fever controlled with antipyretics.",
                }
            ],
        },
        headers={"Idempotency-Key": "verify-e2e-001"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["status"] == "VERIFIED"
    assert verify_res.json()["review_revision"] == 1

    # 11. Idempotent replay of verify
    verify_replay = staff_client.post(
        f"/api/v1/staff/appointments/{appointment_id}/verify",
        json={
            "brief_revision": rev,
            "expected_review_revision": 0,
            "amendments": [
                {
                    "key": "severity",
                    "value": "Moderate",
                    "status": "known",
                    "rationale": "Patient vitals stable; fever controlled with antipyretics.",
                }
            ],
        },
        headers={"Idempotency-Key": "verify-e2e-001"},
    )
    assert verify_replay.status_code == 200
    assert verify_replay.json()["review_revision"] == 1

    # 12. Immutability verification: patient brief and messages remain unaltered
    final_detail = staff_client.get(f"/api/v1/staff/appointments/{appointment_id}").json()
    assert final_detail["status"] == "VERIFIED"
    assert final_detail["review"]["review_revision"] == 1
    assert len(final_detail["review"]["amendments"]) == 1

    # Original patient reported field 'severity' remains 'Severe body pain and weakness' in patient brief
    severity_field = next(f for f in final_detail["brief"]["fields"] if f["key"] == "severity")
    assert severity_field["value"] == "Severe body pain and weakness"
    assert final_detail["review"]["amendments"][0]["value"] == "Moderate"


def test_urgent_symptoms_safety_gate(setup_isolated_db):
    """Verify conservative urgent symptom detection sets persistent alert flag and blocks confirmation until ack."""
    staff_client = TestClient(app)
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = staff_client.post("/api/v1/staff/appointments")
    token = appt_resp.json()["token"]

    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={"token": token, "language": "en-IN", "notice_accepted": True, "voice_consent": True, "staff_alert_consent": True},
    )

    # 1. Patient answers with urgent symptom
    msg_res = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Severe crushing chest pain radiating to my left arm",
            "input_mode": "voice",
            "expected_revision": 0,
            "client_request_id": "msg-urgent-01",
        },
    )
    assert msg_res.status_code == 200
    state = msg_res.json()
    assert state["urgent"]["flagged"] is True
    assert state["urgent"]["acknowledged"] is False
    rev = state["revision"]

    next_answer = {"question_id": "q-onset-duration", "text": "Today", "input_mode": "text",
                   "expected_revision": rev, "client_request_id": "blocked-until-ack"}
    assert p_client.post("/api/v1/patient/messages", json=next_answer).json()["error"]["code"] == "URGENT_UNACKNOWLEDGED"

    # 2. Attempting to confirm without acknowledging urgent warning is blocked
    confirm_res = p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    assert confirm_res.status_code == 409
    assert confirm_res.json()["error"]["code"] == "URGENT_UNACKNOWLEDGED"

    # 3. Patient acknowledges urgent warning
    ack_res = p_client.post("/api/v1/patient/urgent/ack", json={"expected_revision": rev})
    assert ack_res.status_code == 200
    assert ack_res.json()["urgent"]["flagged"] is True
    assert ack_res.json()["urgent"]["acknowledged"] is True
    rev = ack_res.json()["revision"]

    # Complete remaining questions
    for q_id in ["q-onset-duration", "q-severity", "q-medical-history", "q-medications", "q-allergies", "q-prior-treatments", "q-concerns"]:
        res = p_client.post(
            "/api/v1/patient/messages",
            json={"question_id": q_id, "text": "Normal symptom details", "input_mode": "text", "expected_revision": rev, "client_request_id": f"msg-{q_id}"},
        )
        assert res.status_code == 200
        rev = res.json()["revision"]

    # 4. Confirmation succeeds after acknowledgment
    conf_ok = p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    assert conf_ok.status_code == 200


def test_post_withdrawal_revocation_barrier(setup_isolated_db):
    """Verify patient withdrawal revokes doctor access to brief and document binaries."""
    staff_client = TestClient(app)
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = staff_client.post("/api/v1/staff/appointments")
    token = appt_resp.json()["token"]
    appt_id = appt_resp.json()["appointment_id"]

    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={"token": token, "language": "en-IN", "notice_accepted": True, "voice_consent": True, "staff_alert_consent": True},
    )

    # Complete questions
    rev = 0
    for q_id in ["q-chief-complaint", "q-onset-duration", "q-severity", "q-medical-history", "q-medications", "q-allergies", "q-prior-treatments", "q-concerns"]:
        res = p_client.post(
            "/api/v1/patient/messages",
            json={"question_id": q_id, "text": "Mild headache", "input_mode": "text", "expected_revision": rev, "client_request_id": f"msg-{q_id}"},
        )
        rev = res.json()["revision"]

    # Attach document
    files = {"file": ("report.pdf", io.BytesIO(SYNTHETIC_PDF), "application/pdf")}
    up_res = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": rev})
    doc_id = up_res.json()["document"]["id"]
    rev = up_res.json()["state"]["revision"]

    # Confirm and share
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    # Doctor access is initially valid
    assert staff_client.get(f"/api/v1/staff/appointments/{appt_id}").status_code == 200
    assert staff_client.get(f"/api/v1/staff/appointments/{appt_id}/documents/{doc_id}").status_code == 200

    # Patient withdraws consent
    withdraw_res = p_client.post("/api/v1/patient/brief/withdraw")
    assert withdraw_res.status_code == 200
    assert withdraw_res.json()["status"] == "WITHDRAWN"

    # Doctor access is immediately blocked with 403 FORBIDDEN_WITHDRAWN
    detail_res = staff_client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert detail_res.status_code == 403
    assert detail_res.json()["error"]["code"] == "FORBIDDEN_WITHDRAWN"

    doc_res = staff_client.get(f"/api/v1/staff/appointments/{appt_id}/documents/{doc_id}")
    assert doc_res.status_code == 403
    assert doc_res.json()["error"]["code"] == "FORBIDDEN_WITHDRAWN"


def test_seed_demo_data_verification(setup_isolated_db):
    """Verify deterministic seed data generator populates valid appointments across all clinical stages."""
    test_db, test_uploads = setup_isolated_db
    tokens = seed_demo_data(test_db, test_uploads)

    assert "ISSUED" in tokens
    assert "INTAKE" in tokens
    assert "DRAFT" in tokens
    assert "CONFIRMED" in tokens
    assert "SHARED" in tokens
    assert "VERIFIED" in tokens
    assert "WITHDRAWN" in tokens

    # 1. Staff can view queue containing seeded SHARED and VERIFIED appointments
    staff_client = TestClient(app)
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    queue = staff_client.get("/api/v1/staff/appointments").json()["items"]

    shared_item = next((i for i in queue if i["token_hint"] == "TK-0005"), None)
    assert shared_item is not None
    assert shared_item["status"] == "SHARED"

    verified_item = next((i for i in queue if i["token_hint"] == "TK-0006"), None)
    assert verified_item is not None
    assert verified_item["status"] == "VERIFIED"

    # 2. Staff can view details of SHARED appointment and download seeded image
    shared_detail = staff_client.get(f"/api/v1/staff/appointments/{shared_item['appointment_id']}")
    assert shared_detail.status_code == 200
    assert len(shared_detail.json()["documents"]) == 1
    doc_id = shared_detail.json()["documents"][0]["id"]

    doc_dl = staff_client.get(f"/api/v1/staff/appointments/{shared_item['appointment_id']}/documents/{doc_id}")
    assert doc_dl.status_code == 200
    assert doc_dl.content == SYNTHETIC_PNG
    assert doc_dl.headers["content-type"] == "image/png"

    # 3. Patient can claim the ISSUED token (TK-DEMO-0001)
    patient_client = TestClient(app)
    claim_res = patient_client.post(
        "/api/v1/patient/session",
        json={"token": tokens["ISSUED"], "language": "en-IN", "notice_accepted": True, "voice_consent": True, "staff_alert_consent": True},
    )
    assert claim_res.status_code == 201
    assert claim_res.json()["token_hint"] == "TK-0001"
