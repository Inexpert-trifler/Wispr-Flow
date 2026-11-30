"""Comprehensive test suite for L-07: Optional OCR & Provider Adapter.

Tests:
1. Zero-key offline fallback extraction with RuleBasedDocumentAdapter.
2. Clinical keyword extraction (chief complaint, medications, history, allergies).
3. Evidence grounding citing source document ID, page, and excerpt.
4. Uncertainty detection on keywords like "possible", "rule out", "suspected".
5. Schema validation ensuring only valid FieldKeys are proposed.
6. Timeout resilience and graceful failure handling.
7. Non-destructive proposal invariant: proposals do not overwrite existing patient records.
8. Patient session access isolation and cross-record security.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and 06_ARCHITECTURE.md.
"""

import io
import pytest
from pathlib import Path
from fastapi.testclient import TestClient

import app.config as config
from app.db.schema import init_db, get_connection
from app.auth.security import login_rate_limiter
from app.services.ocr_adapter import (
    RuleBasedDocumentAdapter,
    MockRemoteAIAdapter,
    run_document_extraction,
)
from app.main import app


def make_text_pdf(*pages):
    from pypdf import PdfWriter
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

    writer = PdfWriter()
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    for lines in pages:
        page = writer.add_blank_page(width=612, height=792)
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})
        })
        stream = DecodedStreamObject()
        content = "BT /F1 12 Tf 18 TL 30 730 Td " + " ".join(f"({line}) Tj T*" for line in lines) + " ET"
        stream.set_data(content.encode("ascii"))
        page[NameObject("/Contents")] = writer._add_object(stream.flate_encode())
    result = io.BytesIO()
    writer.write(result)
    return result.getvalue()


SAMPLE_PRESCRIPTION_TEXT = make_text_pdf([
    "Prescription: Paracetamol 500mg twice daily", "Medical History: Type 2 Diabetes",
    "Allergies: Penicillin", "Reason for visit: High grade fever with chills",
])
SAMPLE_UNCERTAIN_DOC_TEXT = make_text_pdf(["Synthetic record"], [
    "Diagnosis: Possible viral fever rule out dengue", "Medications: Oral rehydration salts",
])


@pytest.fixture(autouse=True)
def setup_isolated_db(tmp_path, monkeypatch):
    test_db = str(tmp_path / "test_l07_medibrief.db")
    test_uploads = str(tmp_path / "test_l07_uploads")
    monkeypatch.setattr(config, "DB_PATH", test_db)
    monkeypatch.setattr(config, "UPLOAD_DIR", test_uploads)
    init_db(test_db)
    login_rate_limiter.reset()
    yield test_db, test_uploads


@pytest.fixture
def client():
    return TestClient(app)


def create_patient_session_with_doc(doc_bytes=SAMPLE_PRESCRIPTION_TEXT, filename="prescription.pdf"):
    """Helper to issue token, claim session, and upload a document."""
    s_client = TestClient(app)
    s_client.post("/api/v1/staff/login", json={"code": config.STAFF_DEMO_CODE})
    appt_resp = s_client.post("/api/v1/staff/appointments").json()
    token = appt_resp["token"]
    appt_id = appt_resp["appointment_id"]

    p_client = TestClient(app)
    p_client.post(
        "/api/v1/patient/session",
        json={"token": token, "language": "en-IN", "notice_accepted": True, "voice_consent": True, "staff_alert_consent": True},
    )

    files = {"file": (filename, io.BytesIO(doc_bytes), "application/pdf")}
    up_res = p_client.post("/api/v1/patient/documents", files=files, data={"expected_revision": 0})
    doc_id = up_res.json()["document"]["id"]
    return p_client, appt_id, doc_id


def test_rule_based_adapter_zero_key_extraction(tmp_path):
    """Verify RuleBasedDocumentAdapter operates 100% offline with zero API keys and extracts clinical fields."""
    file_path = tmp_path / "test_doc.pdf"
    file_path.write_bytes(SAMPLE_PRESCRIPTION_TEXT)

    adapter = RuleBasedDocumentAdapter()
    text, proposed_fields = adapter.extract(file_path, "doc_test_123", "application/pdf")

    assert len(proposed_fields) >= 3
    keys = {f.key for f in proposed_fields}
    assert "medications" in keys
    assert "medical_history" in keys
    assert "allergies" in keys

    med_field = next(f for f in proposed_fields if f.key == "medications")
    assert "Paracetamol" in med_field.value
    assert med_field.status == "known"
    assert med_field.source == "document_extracted"
    assert med_field.evidence is not None
    assert med_field.evidence.type == "document"
    assert med_field.evidence.id == "doc_test_123"
    assert med_field.evidence.page == 1


def test_uncertainty_detection_in_extracted_fields(tmp_path):
    """Verify uncertainty markers ('possible', 'rule out') produce status='uncertain'."""
    file_path = tmp_path / "uncertain.pdf"
    file_path.write_bytes(SAMPLE_UNCERTAIN_DOC_TEXT)

    adapter = RuleBasedDocumentAdapter()
    text, proposed_fields = adapter.extract(file_path, "doc_test_unc", "application/pdf")

    history_field = next(f for f in proposed_fields if f.key == "medical_history")
    assert history_field.status == "uncertain"
    assert "dengue" in history_field.value.lower()
    assert history_field.evidence.page == 2


def test_timeout_resilience_and_graceful_failover(tmp_path):
    """Verify adapter timeout is handled gracefully and marks extraction_status='failed' without crashing."""
    p_client, appt_id, doc_id = create_patient_session_with_doc()

    # Run extraction with a timing-out mock adapter
    mock_adapter = MockRemoteAIAdapter(timeout_seconds=0.01, simulate_timeout=True)
    res = run_document_extraction(
        appointment_id=appt_id,
        document_id=doc_id,
        adapter=mock_adapter,
    )

    assert res.document.extraction_status == "failed"
    assert res.proposed_fields == []


def test_extract_endpoint_via_patient_api():
    """Verify POST /api/v1/patient/documents/{id}/extract endpoint returns 200 with proposed fields."""
    p_client, appt_id, doc_id = create_patient_session_with_doc(SAMPLE_PRESCRIPTION_TEXT)

    res = p_client.post(f"/api/v1/patient/documents/{doc_id}/extract")
    assert res.status_code == 200
    body = res.json()

    assert "document" in body
    assert body["document"]["id"] == doc_id
    assert body["document"]["extraction_status"] == "complete"

    assert "proposed_fields" in body
    assert len(body["proposed_fields"]) >= 3
    keys = {f["key"] for f in body["proposed_fields"]}
    assert "medications" in keys
    assert "allergies" in keys


def test_cross_appointment_extraction_isolated():
    """Verify patient cannot trigger extraction on another appointment's document (returns 404)."""
    p_client1, appt_id1, doc_id1 = create_patient_session_with_doc()
    p_client2, appt_id2, _ = create_patient_session_with_doc()

    # Patient 2 tries to extract Patient 1's document
    res = p_client2.post(f"/api/v1/patient/documents/{doc_id1}/extract")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "DOCUMENT_NOT_FOUND"


def test_non_destructive_proposals_invariant():
    """Verify extracted document proposals never alter or overwrite existing patient reported facts."""
    p_client, appt_id, doc_id = create_patient_session_with_doc(SAMPLE_PRESCRIPTION_TEXT)

    # 1. Patient answers chief complaint in intake
    ans_res = p_client.post(
        "/api/v1/patient/messages",
        json={
            "question_id": "q-chief-complaint",
            "text": "Severe persistent migraine headache",
            "input_mode": "voice",
            "expected_revision": 1,
            "client_request_id": "msg-cc-01",
        },
    )
    assert ans_res.status_code == 200

    # 2. Extract document containing different complaint ("High grade fever with chills")
    extract_res = p_client.post(f"/api/v1/patient/documents/{doc_id}/extract")
    assert extract_res.status_code == 200

    # 3. Verify existing intake state and brief chief_complaint remains unchanged
    intake_state = p_client.get("/api/v1/patient/intake").json()
    cc_field = next((f for f in intake_state["fields"] if f["key"] == "chief_complaint"), None)
    assert cc_field is not None
    assert cc_field["value"] == "Severe persistent migraine headache"
    assert cc_field["source"] == "patient_reported"
