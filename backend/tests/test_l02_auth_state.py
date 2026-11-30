"""Comprehensive test suite for L-02: Authorization, State Transitions, Pre-Share Privacy, Origin/CSRF, Rate Limiting & Minimal Audit.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and lakshya.md.
"""

import json
import uuid
from datetime import datetime, timezone, timedelta
import pytest
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.db.repository import (
    create_appointment,
    claim_appointment,
    create_session,
    hash_token,
    update_appointment_status,
)
from app.auth.security import login_rate_limiter, RateLimiter
from app.services.state_machine import validate_transition
from app.main import app
from fastapi import HTTPException


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l02_medibrief.db")
    test_uploads = str(tmp_path / "test_l02_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db


@pytest.fixture
def client():
    return TestClient(app)


# --- 1. Missing / Expired / Revoked Roles Tests ---

def test_missing_role_access_denied(client):
    # Staff endpoint without cookie
    resp = client.get("/api/v1/staff/appointments")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_STAFF"

    # Patient endpoint without cookie
    resp2 = client.get("/api/v1/patient/intake")
    assert resp2.status_code == 401
    assert resp2.json()["error"]["code"] == "UNAUTHORIZED_PATIENT"


def test_expired_and_revoked_session(client):
    conn = get_connection(config.DB_PATH)
    try:
        # Create expired staff session
        expired_token, s_id = create_session(role="staff", ttl_hours=-1)

        client.cookies.set(config.STAFF_COOKIE_NAME, expired_token)
        resp = client.get("/api/v1/staff/appointments")
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "UNAUTHORIZED_STAFF"

        # Create active staff session then revoke it
        active_token, s2_id = create_session(role="staff", ttl_hours=2)
        with conn:
            conn.execute(
                "UPDATE sessions SET revoked_at = ? WHERE id = ?",
                (datetime.now(timezone.utc).isoformat(), s2_id),
            )

        client.cookies.set(config.STAFF_COOKIE_NAME, active_token)
        resp2 = client.get("/api/v1/staff/appointments")
        assert resp2.status_code == 401
        assert resp2.json()["error"]["code"] == "UNAUTHORIZED_STAFF"
    finally:
        conn.close()


# --- 2. Staff Queue & Pre-Share Privacy Gates ---

def test_staff_queue_pre_share_privacy(client):
    # Staff logs in
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})

    # Issue 2 appointments
    appt1 = client.post("/api/v1/staff/appointments").json()
    appt2 = client.post("/api/v1/staff/appointments").json()

    # Patient 1 claims with urgent flag=True, but alert_consent=False
    p_client1 = TestClient(app)
    p_client1.post(
        "/api/v1/patient/session",
        json={
            "token": appt1["token"],
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": False,
        },
    )
    # Simulate urgent symptom detected on appointment 1
    conn = get_connection(config.DB_PATH)
    try:
        with conn:
            conn.execute("UPDATE intakes SET urgent_flag = 1 WHERE appointment_id = ?", (appt1["appointment_id"],))
    finally:
        conn.close()

    # Patient 2 claims with urgent flag=True and alert_consent=True
    p_client2 = TestClient(app)
    p_client2.post(
        "/api/v1/patient/session",
        json={
            "token": appt2["token"],
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    conn2 = get_connection(config.DB_PATH)
    try:
        with conn2:
            conn2.execute("UPDATE intakes SET urgent_flag = 1 WHERE appointment_id = ?", (appt2["appointment_id"],))
    finally:
        conn2.close()

    # Staff checks queue
    q_resp = client.get("/api/v1/staff/appointments")
    assert q_resp.status_code == 200
    items = q_resp.json()["items"]
    assert len(items) == 2

    item1 = next(it for it in items if it["appointment_id"] == appt1["appointment_id"])
    item2 = next(it for it in items if it["appointment_id"] == appt2["appointment_id"])

    # Pre-share privacy: Item 1 has urgent_alert FALSE because alert_consent was False!
    assert item1["urgent_alert"] is False
    # Item 2 has urgent_alert TRUE because alert_consent was True!
    assert item2["urgent_alert"] is True

    # Pre-share privacy: Queue contains NO clinical messages or text
    assert "messages" not in item1
    assert "brief" not in item1


def test_staff_cannot_read_appointment_detail_pre_share(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt = client.post("/api/v1/staff/appointments").json()
    appt_id = appt["appointment_id"]

    # 1. State: ISSUED
    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    # 2. State: INTAKE
    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={
            "token": appt["token"],
            "language": "en-IN",
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    # 3. State: DRAFT
    update_appointment_status(appt_id, "DRAFT")
    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    # 4. State: CONFIRMED
    update_appointment_status(appt_id, "CONFIRMED")
    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"

    # 5. Verify audit log records pre-share denied access
    conn = get_connection(config.DB_PATH)
    try:
        audits = conn.execute(
            "SELECT action FROM audit_events WHERE appointment_id = ? AND action = 'denied_access_pre_share'",
            (appt_id,),
        ).fetchall()
        assert len(audits) >= 1
    finally:
        conn.close()


def test_staff_cannot_read_withdrawn_appointment(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt = client.post("/api/v1/staff/appointments").json()
    appt_id = appt["appointment_id"]

    # Transition to INTAKE then WITHDRAWN
    update_appointment_status(appt_id, "INTAKE")
    update_appointment_status(appt_id, "WITHDRAWN")

    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "FORBIDDEN_WITHDRAWN"


def test_staff_read_shared_and_verified_appointment(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt = client.post("/api/v1/staff/appointments").json()
    appt_id = appt["appointment_id"]

    # Transition through to SHARED
    update_appointment_status(appt_id, "INTAKE")
    update_appointment_status(appt_id, "DRAFT")
    update_appointment_status(appt_id, "CONFIRMED")
    update_appointment_status(appt_id, "SHARED")

    # Add mock brief in DB
    conn = get_connection(config.DB_PATH)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO briefs (id, appointment_id, revision, fields_json, patient_summary, missing_fields_json, created_at)
                VALUES (?, ?, 1, ?, 'Fever for 2 days', '[]', ?)
                """,
                (
                    str(uuid.uuid4()),
                    appt_id,
                    json.dumps([{"key": "chief_complaint", "value": "Fever", "status": "known", "source": "patient_reported", "evidence": None}]),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
    finally:
        conn.close()

    resp = client.get(f"/api/v1/staff/appointments/{appt_id}")
    assert resp.status_code == 200
    detail = resp.json()
    assert detail["appointment_id"] == appt_id
    assert detail["status"] == "SHARED"
    assert detail["brief"] is not None
    assert detail["brief"]["patient_summary"] == "Fever for 2 days"


def test_non_existent_appointment_returns_404(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    fake_id = str(uuid.uuid4())
    resp = client.get(f"/api/v1/staff/appointments/{fake_id}")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "APPOINTMENT_NOT_FOUND"


# --- 3. Origin & CSRF Protection ---

def test_cross_origin_mutation_rejected_without_csrf(client):
    # Cross-origin request without CSRF token
    resp = client.post(
        "/api/v1/staff/login",
        json={"code": config.STAFF_DEMO_CODE},
        headers={"Origin": "https://malicious-phishing-site.com"},
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "CSRF_FORBIDDEN"


def test_browser_writes_require_same_origin(client):
    # Same origin
    resp = client.post(
        "/api/v1/staff/login",
        json={"code": config.STAFF_DEMO_CODE},
        headers={"Origin": "http://testserver"},
    )
    assert resp.status_code == 200

    # A custom header does not establish a trusted browser origin.
    resp2 = client.post(
        "/api/v1/staff/login",
        json={"code": config.STAFF_DEMO_CODE},
        headers={
            "Origin": "https://partner-portal.com",
            "x-csrf-token": "valid-custom-token",
        },
    )
    assert resp2.status_code == 403


# --- 4. Rate Limiting Tests ---

def test_staff_login_rate_limiting(client):
    custom_limiter = RateLimiter(limit=3, window_seconds=60)

    # First 3 requests succeed
    for _ in range(3):
        assert not custom_limiter.is_rate_limited("test-ip:/api/v1/staff/login")

    # 4th request is rate limited
    assert custom_limiter.is_rate_limited("test-ip:/api/v1/staff/login")


# --- 5. State Machine Transition Validation ---

def test_state_machine_valid_transitions():
    # Valid lifecycle transitions
    validate_transition("ISSUED", "INTAKE")
    validate_transition("INTAKE", "DRAFT")
    validate_transition("DRAFT", "CONFIRMED")
    validate_transition("CONFIRMED", "SHARED")
    validate_transition("SHARED", "VERIFIED")
    validate_transition("SHARED", "WITHDRAWN")
    validate_transition("DRAFT", "INTAKE")  # Patient correction back to intake
    validate_transition("CONFIRMED", "DRAFT")  # Patient correction back to draft


def test_state_machine_invalid_transitions():
    # Illegal transitions
    with pytest.raises(HTTPException) as exc1:
        validate_transition("ISSUED", "SHARED")
    assert exc1.value.status_code == 409
    assert exc1.value.detail["code"] == "INVALID_STATE_TRANSITION"

    with pytest.raises(HTTPException) as exc2:
        validate_transition("VERIFIED", "DRAFT")
    assert exc2.value.status_code == 409

    with pytest.raises(HTTPException) as exc3:
        validate_transition("WITHDRAWN", "INTAKE")
    assert exc3.value.status_code == 409


# --- 6. Audit Trail Minimal Verification ---

def test_audit_trail_recorded_without_clinical_pii(client):
    client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt = client.post("/api/v1/staff/appointments").json()
    appt_id = appt["appointment_id"]

    conn = get_connection(config.DB_PATH)
    try:
        audits = conn.execute(
            "SELECT * FROM audit_events WHERE appointment_id = ?", (appt_id,)
        ).fetchall()
        assert len(audits) >= 1
        for a in audits:
            # Audit events MUST NOT have health content
            assert "fever" not in str(a["action"]).lower()
            assert "pain" not in str(a["action"]).lower()
            assert a["actor_role"] in ("staff", "patient", "system")
    finally:
        conn.close()
