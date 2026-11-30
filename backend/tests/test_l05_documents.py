"""Comprehensive test suite for L-05: Document Upload, Content Validation, Secure Storage & Authorized Retrieval.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and 09_AI_CODING_RULES.md.
"""

import io
import json
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.auth.security import login_rate_limiter
from app.main import app


# Minimal valid magic byte payloads
VALID_PDF_BYTES = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
VALID_PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
VALID_JPEG_BYTES = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.' \",#\x1c\x1c(7),01444\x1f'9=82<.342\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9"


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l05_medibrief.db")
    test_uploads = str(tmp_path / "test_l05_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db


@pytest.fixture
def client():
    return TestClient(app)


def create_patient_session(client, language="en-IN"):
    """Helper to issue token as staff and claim session as patient."""
    staff_client = TestClient(app)
    staff_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = staff_client.post("/api/v1/staff/appointments")
    token = appt_resp.json()["token"]
    appointment_id = appt_resp.json()["appointment_id"]

    patient_client = TestClient(app)
    patient_client.post(
        "/api/v1/patient/session",
        json={
            "token": token,
            "language": language,
            "notice_accepted": True,
            "voice_consent": True,
            "staff_alert_consent": True,
        },
    )
    return patient_client, staff_client, appointment_id


def complete_intake_to_draft(p_client, start_rev=0):
    """Helper to answer intake questions and transition appointment into DRAFT status."""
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
    rev = start_rev
    for q_id, text in answers:
        resp = p_client.post(
            "/api/v1/patient/messages",
            json={
                "question_id": q_id,
                "text": text,
                "input_mode": "voice",
                "expected_revision": rev,
                "client_request_id": f"req-{q_id}-{rev}",
            },
        )
        assert resp.status_code == 200
        rev = resp.json()["revision"]
    return rev


def test_valid_pdf_upload_success():
    """Verify valid PDF upload returns 201, increments revision, and stores DocumentMeta."""
    p_client, _, appt_id = create_patient_session(TestClient(app))

    intake_res = p_client.get("/api/v1/patient/intake").json()
    assert intake_res["revision"] == 0
    assert len(intake_res["documents"]) == 0

    files = {"file": ("blood_report.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    data = {"expected_revision": "0"}

    resp = p_client.post("/api/v1/patient/documents", files=files, data=data)
    assert resp.status_code == 201
    body = resp.json()

    assert "document" in body
    assert "state" in body

    doc = body["document"]
    assert doc["id"].startswith("doc_")
    assert doc["original_name"] == "blood_report.pdf"
    assert doc["mime_type"] == "application/pdf"
    assert doc["size_bytes"] == len(VALID_PDF_BYTES)
    assert doc["extraction_status"] == "not_requested"

    state = body["state"]
    assert state["revision"] == 1
    assert len(state["documents"]) == 1
    assert state["documents"][0]["id"] == doc["id"]


def test_valid_png_and_jpeg_upload_success():
    """Verify image uploads (PNG and JPEG) succeed with correct mime type detection."""
    p_client, _, _ = create_patient_session(TestClient(app))

    # 1. Upload PNG
    files_png = {"file": ("scan_image.png", io.BytesIO(VALID_PNG_BYTES), "image/png")}
    resp1 = p_client.post("/api/v1/patient/documents", files=files_png, data={"expected_revision": 0})
    assert resp1.status_code == 201
    doc1 = resp1.json()["document"]
    assert doc1["mime_type"] == "image/png"
    assert resp1.json()["state"]["revision"] == 1

    # 2. Upload JPEG
    files_jpg = {"file": ("prescription.jpg", io.BytesIO(VALID_JPEG_BYTES), "image/jpeg")}
    resp2 = p_client.post("/api/v1/patient/documents", files=files_jpg, data={"expected_revision": 1})
    assert resp2.status_code == 201
    doc2 = resp2.json()["document"]
    assert doc2["mime_type"] == "image/jpeg"
    assert resp2.json()["state"]["revision"] == 2
    assert len(resp2.json()["state"]["documents"]) == 2


def test_oversize_document_rejected():
    """Verify files exceeding 10MB are rejected with 413 PAYLOAD_TOO_LARGE."""
    p_client, _, _ = create_patient_session(TestClient(app))

    # 10MB + 10 bytes
    huge_bytes = VALID_PDF_BYTES + b"0" * (10 * 1024 * 1024)
    files = {"file": ("huge.pdf", io.BytesIO(huge_bytes), "application/pdf")}
    resp = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})

    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_empty_document_rejected():
    """Verify 0-byte file is rejected with 400 EMPTY_FILE."""
    p_client, _, _ = create_patient_session(TestClient(app))

    files = {"file": ("empty.pdf", io.BytesIO(b""), "application/pdf")}
    resp = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})

    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "EMPTY_FILE"


def test_content_type_spoofing_rejected():
    """Verify executable or text disguised as PDF/PNG is rejected via magic byte inspection."""
    p_client, _, _ = create_patient_session(TestClient(app))

    # Disguised Windows executable
    fake_exe = b"MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff\x00\x00"
    files = {"file": ("malware.pdf", io.BytesIO(fake_exe), "application/pdf")}
    resp = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})

    assert resp.status_code == 415
    assert resp.json()["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"

    # Shell script disguised as image
    fake_script = b"#!/bin/bash\necho 'danger'"
    files2 = {"file": ("script.png", io.BytesIO(fake_script), "image/png")}
    resp2 = p_client.post("/api/v1/patient/documents", files=files2, data={"expected_revision": 0})

    assert resp2.status_code == 415
    assert resp2.json()["error"]["code"] == "UNSUPPORTED_MEDIA_TYPE"


def test_max_documents_per_appointment_exceeded():
    """Verify maximum of 3 documents per appointment is enforced (400 MAX_DOCUMENTS_EXCEEDED)."""
    p_client, _, _ = create_patient_session(TestClient(app))

    for i in range(3):
        f = {"file": (f"doc_{i}.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
        r = p_client.post("/api/v1/patient/documents", files=f, data={"expected_revision": i})
        assert r.status_code == 201

    # 4th document
    f_extra = {"file": ("doc_4.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    r_extra = p_client.post("/api/v1/patient/documents", files=f_extra, data={"expected_revision": 3})

    assert r_extra.status_code == 400
    assert r_extra.json()["error"]["code"] == "MAX_DOCUMENTS_EXCEEDED"


def test_stale_revision_rejected():
    """Verify upload fails with 409 STALE_REVISION if expected_revision mismatches."""
    p_client, _, _ = create_patient_session(TestClient(app))

    files = {"file": ("doc.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    resp = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 42})

    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "STALE_REVISION"


def test_upload_blocked_after_brief_confirmation():
    """Verify documents cannot be uploaded after brief has been confirmed (409 STATE_CONFLICT)."""
    p_client, _, _ = create_patient_session(TestClient(app))

    # Complete questions into DRAFT
    rev = complete_intake_to_draft(p_client, start_rev=0)

    # Confirm brief
    conf_res = p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    assert conf_res.status_code == 200

    # Attempt document upload after confirmation
    files = {"file": ("late_doc.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    resp = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": rev})

    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "STATE_CONFLICT"


def test_idempotent_upload_retry():
    """Verify retrying with the same Idempotency-Key returns the cached response, and mismatch returns 409."""
    p_client, _, _ = create_patient_session(TestClient(app))

    headers = {"Idempotency-Key": "idemp-upload-001"}
    files = {"file": ("report.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    resp1 = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0}, headers=headers)
    assert resp1.status_code == 201
    doc_id = resp1.json()["document"]["id"]

    # Replay with same key and same file
    files_replay = {"file": ("report.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    resp2 = p_client.post("/api/v1/patient/documents", files=files_replay, data={"expected_revision": 0}, headers=headers)
    assert resp2.status_code == 201
    assert resp2.json()["document"]["id"] == doc_id

    # Replay with same key but different file content
    files_conflict = {"file": ("other.png", io.BytesIO(VALID_PNG_BYTES), "image/png")}
    resp3 = p_client.post("/api/v1/patient/documents", files=files_conflict, data={"expected_revision": 0}, headers=headers)
    assert resp3.status_code == 409
    assert resp3.json()["error"]["code"] == "IDEMPOTENCY_CONFLICT"


def test_patient_download_own_document():
    """Verify patient can download their own uploaded document binary."""
    p_client, _, _ = create_patient_session(TestClient(app))

    files = {"file": ("test_doc.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    upload_res = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id = upload_res.json()["document"]["id"]

    # Download document
    dl_res = p_client.get(f"/api/v1/patient/documents/{doc_id}")
    assert dl_res.status_code == 200
    assert dl_res.content == VALID_PDF_BYTES
    assert dl_res.headers["content-type"] == "application/pdf"
    assert "attachment" in dl_res.headers["content-disposition"]
    assert dl_res.headers.get("x-content-type-options") == "nosniff"


def test_patient_cross_appointment_download_denied():
    """Verify patient cannot access or download documents belonging to another appointment."""
    p_client1, _, _ = create_patient_session(TestClient(app))
    p_client2, _, _ = create_patient_session(TestClient(app))

    files = {"file": ("private1.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    up1 = p_client1.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id1 = up1.json()["document"]["id"]

    # Patient 2 tries to download Patient 1's document
    res = p_client2.get(f"/api/v1/patient/documents/{doc_id1}")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "DOCUMENT_NOT_FOUND"


def test_path_traversal_prevention():
    """Verify directory traversal in original filename is stripped and contained in upload directory."""
    p_client, _, _ = create_patient_session(TestClient(app))

    traversal_name = "../../../../etc/passwd.pdf"
    files = {"file": (traversal_name, io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    res = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    assert res.status_code == 201

    sanitized_name = res.json()["document"]["original_name"]
    assert "/" not in sanitized_name
    assert ".." not in sanitized_name

    # File on disk must reside inside UPLOAD_DIR
    upload_files = list(Path(config.UPLOAD_DIR).iterdir())
    assert len(upload_files) == 1
    assert upload_files[0].is_relative_to(Path(config.UPLOAD_DIR).resolve())


def test_staff_download_pre_share_denied():
    """Verify staff cannot download documents before patient shares the brief (403 PRE_SHARE_FORBIDDEN)."""
    p_client, s_client, appt_id = create_patient_session(TestClient(app))

    files = {"file": ("records.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    up = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id = up.json()["document"]["id"]

    # Staff attempt to download pre-share
    res = s_client.get(f"/api/v1/staff/appointments/{appt_id}/documents/{doc_id}")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "PRE_SHARE_FORBIDDEN"


def test_staff_download_post_share_success():
    """Verify staff can download document binary once brief has been shared."""
    p_client, s_client, appt_id = create_patient_session(TestClient(app))

    # 1. Upload doc
    files = {"file": ("records.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    up = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id = up.json()["document"]["id"]

    # 2. Complete questions to DRAFT
    rev = complete_intake_to_draft(p_client, start_rev=1)

    # 3. Confirm and share
    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    # 4. Staff download document
    res = s_client.get(f"/api/v1/staff/appointments/{appt_id}/documents/{doc_id}")
    assert res.status_code == 200
    assert res.content == VALID_PDF_BYTES
    assert res.headers["content-type"] == "application/pdf"
    assert "attachment" in res.headers["content-disposition"]
    assert res.headers.get("x-content-type-options") == "nosniff"


def test_staff_download_post_withdrawal_denied():
    """Verify staff download is blocked with 403 FORBIDDEN_WITHDRAWN after patient withdrawal."""
    p_client, s_client, appt_id = create_patient_session(TestClient(app))

    files = {"file": ("records.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    up = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id = up.json()["document"]["id"]

    rev = complete_intake_to_draft(p_client, start_rev=1)

    p_client.post("/api/v1/patient/brief/confirm", json={"revision": rev})
    p_client.post("/api/v1/patient/brief/share", json={"revision": rev, "consent": True})

    # Withdraw
    w_res = p_client.post("/api/v1/patient/brief/withdraw")
    assert w_res.status_code == 200

    # Staff attempt download
    res = s_client.get(f"/api/v1/staff/appointments/{appt_id}/documents/{doc_id}")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "FORBIDDEN_WITHDRAWN"


def test_staff_cross_record_document_download_denied():
    """Verify staff cannot download document from a mismatched appointment ID (returns 404)."""
    p_client1, s_client, appt_id1 = create_patient_session(TestClient(app))
    _, _, appt_id2 = create_patient_session(TestClient(app))

    files = {"file": ("records.pdf", io.BytesIO(VALID_PDF_BYTES), "application/pdf")}
    up = p_client1.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id1 = up.json()["document"]["id"]

    # Staff requests doc_id1 using appt_id2
    res = s_client.get(f"/api/v1/staff/appointments/{appt_id2}/documents/{doc_id1}")
    assert res.status_code in (403, 404)
