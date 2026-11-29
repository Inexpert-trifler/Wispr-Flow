"""Comprehensive test suite for L-03: Intake Engine, Question Progression, Evidence Extraction, Idempotency & Urgent Symptom Detection.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and lakshya.md.
"""

import uuid
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.auth.security import login_rate_limiter
from app.main import app


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l03_medibrief.db")
    test_uploads = str(tmp_path / "test_l03_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db


@pytest.fixture
def client():
    return TestClient(app)


def claim_demo_patient(client, language="en-IN"):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    raw_token = appt_resp.json()["token"]

    p_client = TestClient(app)
    claim_resp = p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": language,
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert claim_resp.status_code == 201
    return p_client, claim_resp.json()


# --- 1. Question Progression & Evidence-Grounded Extraction ---

def test_submit_answer_progresses_question_and_bumps_revision(client):
    p_client, state = claim_demo_patient(client, language="en-IN")
    assert state["revision"] == 0
    assert state["question"]["id"] == "q-chief-complaint"
    assert state["question"]["field_key"] == "chief_complaint"

    # Submit first answer
    req_id = str(uuid.uuid4())
    ans_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Severe fever and body chills for 3 days",
            "input_mode": "voice",
            "expected_revision": 0,
            "client_request_id": req_id,
        },
    )
    assert ans_resp.status_code == 200
    new_state = ans_resp.json()
    assert new_state["revision"] == 1
    # Progressed to next question
    assert new_state["question"]["id"] == "q-onset-duration"

    # Verified evidence-grounded field
    fields = new_state["fields"]
    assert len(fields) == 1
    f = fields[0]
    assert f["key"] == "chief_complaint"
    assert f["value"] == "Severe fever and body chills for 3 days"
    assert f["status"] == "known"
    assert f["source"] == "patient_reported"
    assert f["evidence"] is not None
    assert f["evidence"]["type"] == "message"
    assert "Severe fever" in f["evidence"]["excerpt"]

    # Verified messages recorded
    messages = new_state["messages"]
    patient_msgs = [m for m in messages if m["role"] == "patient"]
    assert len(patient_msgs) == 1
    assert patient_msgs[0]["text"] == "Severe fever and body chills for 3 days"
    assert patient_msgs[0]["input_mode"] == "voice"


def test_full_question_progression_transitions_to_draft(client):
    p_client, state = claim_demo_patient(client, language="en-IN")
    rev = state["revision"]

    # Answering questions until the end
    while state["question"] is not None:
        q_id = state["question"]["id"]
        ans_resp = p_client.post(
            "/api/v1/patient/messages",
            json={
                "question_id": q_id,
                "text": f"Patient answer for {q_id}",
                "input_mode": "text",
                "expected_revision": rev,
                "client_request_id": str(uuid.uuid4()),
            },
        )
        assert ans_resp.status_code == 200
        state = ans_resp.json()
        rev = state["revision"]

    # All questions completed -> question is None and status is DRAFT
    assert state["question"] is None
    assert state["status"] == "DRAFT"
    assert len(state["fields"]) == 6


# --- 2. Skip Logic & Unknown Status ---

def test_mandatory_question_cannot_be_skipped(client):
    p_client, state = claim_demo_patient(client, language="en-IN")
    assert state["question"]["skippable"] is False

    skip_resp = p_client.post(
        "/api/v1/patient/skip",
        json={
            "question_id": "q-chief-complaint",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert skip_resp.status_code == 400
    assert skip_resp.json()["error"]["code"] == "QUESTION_NOT_SKIPPABLE"


def test_skippable_question_records_unknown_field(client):
    p_client, state = claim_demo_patient(client, language="en-IN")

    # Answer mandatory q-chief-complaint and q-onset-duration first
    p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Headache",
            "input_mode": "text",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    state2 = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-onset-duration",
            "text": "Since yesterday",
            "input_mode": "text",
            "expected_revision": 1,
            "client_request_id": str(uuid.uuid4()),
        },
    ).json()

    # Now on q-severity which is skippable
    assert state2["question"]["id"] == "q-severity"
    assert state2["question"]["skippable"] is True

    # Skip question
    skip_resp = p_client.post(
        "/api/v1/patient/skip",
        json={
            "question_id": "q-severity",
            "expected_revision": 2,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert skip_resp.status_code == 200
    state3 = skip_resp.json()
    assert state3["revision"] == 3
    assert state3["question"]["id"] == "q-medical-history"

    # Verify severity field recorded as unknown with null value
    severity_field = next(f for f in state3["fields"] if f["key"] == "severity")
    assert severity_field["value"] is None
    assert severity_field["status"] == "unknown"


# --- 3. Uncertainty vs Known Fact ---

def test_uncertain_statement_detected(client):
    p_client, state = claim_demo_patient(client, language="en-IN")

    ans_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "I am not sure, maybe I have a stomach bug or food poisoning",
            "input_mode": "voice",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert ans_resp.status_code == 200
    state = ans_resp.json()
    f = next(f for f in state["fields"] if f["key"] == "chief_complaint")
    assert f["status"] == "uncertain"
    assert "not sure" in f["value"]


# --- 4. Urgent Symptoms Detection & Acknowledgment ---

def test_conservative_urgent_symptoms_flagged_and_acknowledged(client):
    p_client, state = claim_demo_patient(client, language="en-IN")
    assert state["urgent"]["flagged"] is False

    # Patient reports severe chest pain and difficulty breathing
    ans_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "I have sudden severe chest pain and difficulty breathing",
            "input_mode": "voice",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert ans_resp.status_code == 200
    state = ans_resp.json()
    assert state["urgent"]["flagged"] is True
    assert state["urgent"]["acknowledged"] is False
    assert "chest pain" in state["urgent"]["message"].lower()

    # Patient acknowledges urgent advisory
    ack_resp = p_client.post(
        "/api/v1/patient/urgent/ack",
        json={"expected_revision": 1},
    )
    assert ack_resp.status_code == 200
    ack_state = ack_resp.json()
    assert ack_state["urgent"]["flagged"] is True
    assert ack_state["urgent"]["acknowledged"] is True


def test_multilingual_urgent_keywords(client):
    # Hindi phrase: 'saans phoolna'
    p_client_hi, _ = claim_demo_patient(client, language="hi-IN")
    ans_hi = p_client_hi.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Mera saans phoolna shuru ho gaya hai",
            "input_mode": "voice",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    ).json()
    assert ans_hi["urgent"]["flagged"] is True


# --- 5. Stale Revision & Idempotency / Retries ---

def test_stale_revision_rejected(client):
    p_client, state = claim_demo_patient(client, language="en-IN")

    # Wrong revision
    resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Fever",
            "input_mode": "text",
            "expected_revision": 99,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "STALE_REVISION"


def test_idempotent_retry_with_same_client_request_id(client):
    p_client, state = claim_demo_patient(client, language="en-IN")
    req_id = str(uuid.uuid4())

    first_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Fever for 2 days",
            "input_mode": "text",
            "expected_revision": 0,
            "client_request_id": req_id,
        },
    )
    assert first_resp.status_code == 200
    state1 = first_resp.json()
    assert state1["revision"] == 1

    # Retry same payload & client_request_id
    retry_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Fever for 2 days",
            "input_mode": "text",
            "expected_revision": 0,
            "client_request_id": req_id,
        },
    )
    assert retry_resp.status_code == 200
    state2 = retry_resp.json()
    # Revision must stay 1; no duplicate message
    assert state2["revision"] == 1
    patient_msgs = [m for m in state2["messages"] if m["role"] == "patient"]
    assert len(patient_msgs) == 1

    # Different payload with same client_request_id raises 409
    conflict_resp = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Completely different text",
            "input_mode": "text",
            "expected_revision": 1,
            "client_request_id": req_id,
        },
    )
    assert conflict_resp.status_code == 409
    assert conflict_resp.json()["error"]["code"] == "IDEMPOTENCY_CONFLICT"


# --- 6. Input Validation ---

def test_empty_and_excessive_text_rejected(client):
    p_client, state = claim_demo_patient(client, language="en-IN")

    # Empty text
    resp_empty = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "   ",
            "input_mode": "text",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert resp_empty.status_code == 400
    assert resp_empty.json()["error"]["code"] == "TEXT_REQUIRED"

    # Text > 2000 chars
    resp_huge = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "A" * 2005,
            "input_mode": "text",
            "expected_revision": 0,
            "client_request_id": str(uuid.uuid4()),
        },
    )
    assert resp_huge.status_code == 400
    assert resp_huge.json()["error"]["code"] == "TEXT_TOO_LONG"
