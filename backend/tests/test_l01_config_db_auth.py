"""Comprehensive test suite for L-01: Config, DB, Staff Auth, Token Issuance, Patient Claim & Cookie Separation.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and lakshya.md.
"""

import os
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.db.repository import hash_token
from app.auth.security import login_rate_limiter
from app.main import app


@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    """Isolate SQLite database and uploads directory for each test."""
    test_db = str(tmp_path / "test_medibrief.db")
    test_uploads = str(tmp_path / "test_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db


@pytest.fixture
def client():
    return TestClient(app)


# --- 1. Health & Config Tests ---

def test_health_check_returns_ok(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["mode"] == "demo"


def test_config_returns_runtime_settings(client):
    response = client.get("/api/v1/config")
    assert response.status_code == 200
    data = response.json()
    assert data["mode"] == "demo"
    assert data["voice_provider"] == "local-whisper"
    assert data["ai_provider"] == "rules"
    assert "en-IN" in data["languages"]
    assert "hi-IN" in data["languages"]
    assert "kn-IN" in data["languages"]
    assert "mixed" in data["languages"]


# --- 2. Staff Authentication & Cookie Separation ---

def test_staff_login_invalid_code(client):
    response = client.post("/api/v1/staff/login", json={"code": "wrong-code"})
    assert response.status_code == 401
    err = response.json()["error"]
    assert err["code"] == "INVALID_STAFF_CODE"
    assert "request_id" in err


def test_staff_login_empty_code(client):
    response = client.post("/api/v1/staff/login", json={"code": ""})
    assert response.status_code == 400
    err = response.json()["error"]
    assert err["code"] == "CODE_REQUIRED"


def test_staff_login_and_logout_success(client):
    login_resp = client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    assert login_resp.status_code == 200
    data = login_resp.json()
    assert data["role"] == "staff"
    assert data["mode"] == "demo"
    assert config.STAFF_COOKIE_NAME in login_resp.cookies

    # Logout
    logout_resp = client.post("/api/v1/staff/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json()["ok"] is True


# --- 3. Appointment Token Issuance & At-Rest Hashing ---

def test_issue_appointment_requires_staff(client):
    # Without staff session
    resp = client.post("/api/v1/staff/appointments")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_STAFF"


def test_issue_appointment_success(client):
    # Login staff first
    login_resp = client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    assert login_resp.status_code == 200

    resp = client.post("/api/v1/staff/appointments")
    assert resp.status_code == 201
    data = resp.json()
    assert "appointment_id" in data
    assert "token" in data
    assert "token_hint" in data
    assert "expires_at" in data

    token = data["token"]
    hint = data["token_hint"]
    assert hint.endswith("***")

    # Verify at-rest hashing in database
    conn = get_connection(config.DB_PATH)
    try:
        row = conn.execute("SELECT * FROM appointments WHERE id = ?", (data["appointment_id"],)).fetchone()
        assert row is not None
        assert row["status"] == "ISSUED"
        assert row["claimed_at"] is None
        # Raw token must NOT be in the DB
        assert row["token_hash"] == hash_token(token)
        assert row["token_hash"] != token
    finally:
        conn.close()


# --- 4. Patient Session Claim & Validations ---

def test_claim_patient_session_notice_required(client):
    resp = client.post(
        "/api/v1/patient/session",
        json={
            "token": "SOME_TOKEN",
            "language": "en-IN",
            "notice_accepted": False,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "NOTICE_REQUIRED"


def test_claim_patient_session_invalid_token(client):
    resp = client.post(
        "/api/v1/patient/session",
        json={
            "token": "NON_EXISTENT_TOKEN",
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "INVALID_TOKEN"


def test_claim_patient_session_success(client):
    # 1. Staff creates appointment
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    appt_data = appt_resp.json()
    raw_token = appt_data["token"]

    # 2. Patient claims session
    # Create fresh client without staff cookie to ensure isolation
    patient_client = TestClient(app)
    claim_resp = patient_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "hi-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": False,
        },
    )
    assert claim_resp.status_code == 201
    state = claim_resp.json()
    assert state["appointment_id"] == appt_data["appointment_id"]
    assert state["status"] == "INTAKE"
    assert state["language"] == "hi-IN"
    assert state["revision"] == 0
    assert state["question"] is not None
    assert state["question"]["id"] == "q-chief-complaint"
    assert len(state["messages"]) == 1
    assert state["messages"][0]["role"] == "assistant"
    assert config.PATIENT_COOKIE_NAME in claim_resp.cookies

    # 3. Patient can fetch /api/v1/patient/intake
    intake_resp = patient_client.get("/api/v1/patient/intake")
    assert intake_resp.status_code == 200
    intake_data = intake_resp.json()
    assert intake_data["appointment_id"] == appt_data["appointment_id"]


def test_claim_patient_session_single_claim_enforced(client):
    # Staff creates appointment
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    raw_token = appt_resp.json()["token"]

    p_client = TestClient(app)
    first_claim = p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert first_claim.status_code == 201

    # Second claim attempt with same token must fail with 409
    p_client2 = TestClient(app)
    second_claim = p_client2.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": False,
            "staff_alert_consent": False,
        },
    )
    assert second_claim.status_code == 409
    assert second_claim.json()["error"]["code"] == "ALREADY_CLAIMED"


def test_claim_patient_session_expired_token(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    appt_data = appt_resp.json()
    raw_token = appt_data["token"]

    # Manually expire the appointment in DB
    past_iso = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    conn = get_connection(config.DB_PATH)
    try:
        with conn:
            conn.execute(
                "UPDATE appointments SET expires_at = ? WHERE id = ?",
                (past_iso, appt_data["appointment_id"]),
            )
    finally:
        conn.close()

    p_client = TestClient(app)
    claim_resp = p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    assert claim_resp.status_code == 409
    assert claim_resp.json()["error"]["code"] == "EXPIRED_TOKEN"


# --- 5. Role and Cookie Separation Tests ---

def test_cookie_separation_staff_cannot_access_patient_endpoint(client):
    # Staff logs in
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    assert config.STAFF_COOKIE_NAME in client.cookies

    # Try to access patient intake with staff cookie
    resp = client.get("/api/v1/patient/intake")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_PATIENT"


def test_cookie_separation_patient_cannot_access_staff_endpoint(client):
    # Staff issues token
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    raw_token = appt_resp.json()["token"]

    # Fresh patient client
    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": False,
            "staff_alert_consent": False,
        },
    )
    assert config.PATIENT_COOKIE_NAME in p_client.cookies

    # Try to access staff issue appointment endpoint
    resp = p_client.post("/api/v1/staff/appointments")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_STAFF"


def test_patient_logout_clears_session(client):
    # Staff issues token
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    raw_token = appt_resp.json()["token"]

    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={
            "token": raw_token,
            "language": "kn-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )

    # Verify intake accessible
    assert p_client.get("/api/v1/patient/intake").status_code == 200

    # Logout
    logout_resp = p_client.post("/api/v1/patient/logout")
    assert logout_resp.status_code == 200
    assert logout_resp.json()["ok"] is True

    # Subsequent intake attempt fails
    subsequent = p_client.get("/api/v1/patient/intake")
    assert subsequent.status_code == 401
    assert subsequent.json()["error"]["code"] == "UNAUTHORIZED_PATIENT"


# --- 6. Persistence, Consents and Audit Log Verification ---

def test_db_persistence_across_connections(client):
    # Staff creates appointment
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = client.post("/api/v1/staff/appointments")
    appt_id = appt_resp.json()["appointment_id"]

    # Verify directly via a new independent DB connection
    fresh_conn = get_connection(config.DB_PATH)
    try:
        row = fresh_conn.execute("SELECT * FROM appointments WHERE id = ?", (appt_id,)).fetchone()
        assert row is not None
        assert row["status"] == "ISSUED"

        # Check audit event was recorded
        audit_rows = fresh_conn.execute(
            "SELECT * FROM audit_events WHERE appointment_id = ? AND action = 'issue_appointment'",
            (appt_id,),
        ).fetchall()
        assert len(audit_rows) == 1
        assert audit_rows[0]["actor_role"] == "staff"
    finally:
        fresh_conn.close()


def test_consent_persistence_and_multilingual_claim(client):
    for lang in ["en-IN", "hi-IN", "kn-IN", "mixed"]:
        client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
        appt_resp = client.post("/api/v1/staff/appointments")
        raw_token = appt_resp.json()["token"]
        appt_id = appt_resp.json()["appointment_id"]

        p_client = TestClient(app)
        claim_resp = p_client.post(
            "/api/v1/patient/session",
            json={
                "token": raw_token,
                "language": lang,
                "notice_accepted": True,
                "voice_consent": True,
                "staff_alert_consent": False,
            },
        )
        assert claim_resp.status_code == 201
        state = claim_resp.json()
        assert state["language"] == lang
        assert state["question"] is not None
        assert state["question"]["id"] == "q-chief-complaint"

        # Verify DB consents
        conn = get_connection(config.DB_PATH)
        try:
            consents = conn.execute(
                "SELECT kind, granted FROM consents WHERE appointment_id = ?",
                (appt_id,),
            ).fetchall()
            consent_dict = {c["kind"]: bool(c["granted"]) for c in consents}
            assert consent_dict["intake_notice"] is True
            assert consent_dict["voice_processing"] is True
            assert consent_dict["staff_alert"] is False
        finally:
            conn.close()

