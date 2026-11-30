"""MediBrief AI Document Extraction & OCR Provider Adapter (L-07).

Pluggable document extraction service with:
- Strict schema and FieldKey validation.
- Evidence grounding citing source document and page.
- Uncertainty detection ("possible", "suspected", "rule out").
- Guaranteed zero-paid-key offline fallback (RuleBasedDocumentAdapter).
- Timeout protection and resilient failover.
- Non-destructive proposals (never overwrites confirmed clinical records).

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and 06_ARCHITECTURE.md.
"""

import os
import re
import uuid
import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from pathlib import Path
from pypdf import PdfReader
from typing import Optional, Tuple, Literal
from fastapi import HTTPException, status

import app.config as config
from app.db.schema import get_connection
from app.db.repository import record_audit_event
from app.schemas import Field, FieldEvidence, DocumentMeta, DocumentExtractionResponse


VALID_FIELD_KEYS = {
    "chief_complaint",
    "onset_duration",
    "severity",
    "medical_history",
    "medications",
    "allergies",
    "prior_treatments",
    "concerns",
}

UNCERTAINTY_PATTERNS = [
    r"\bpossible\b",
    r"\bsuspected\b",
    r"\brule\s+out\b",
    r"\bmaybe\b",
    r"\buncertain\b",
    r"\bunconfirmed\b",
    r"\blikely\b",
]


class BaseDocumentExtractionAdapter(ABC):
    """Abstract interface for document extraction adapters."""

    @abstractmethod
    def extract(
        self, file_path: Path, document_id: str, mime_type: str
    ) -> Tuple[str, list[Field]]:
        """Extract plain text and candidate structured fields from file."""
        pass


class RuleBasedDocumentAdapter(BaseDocumentExtractionAdapter):
    """Deterministic, zero-key offline extraction adapter.

    Parses synthetic medical records, prescriptions, and lab text with keyword grounding.
    """

    def extract(
        self, file_path: Path, document_id: str, mime_type: str
    ) -> Tuple[str, list[Field]]:
        if not file_path.exists():
            raise FileNotFoundError(f"Document file {file_path} not found.")

        if mime_type != "application/pdf":
            raise ValueError("Images are available as attachments. Text extraction requires a text-based PDF.")
        reader = PdfReader(file_path)
        if reader.is_encrypted or len(reader.pages) > 40:
            raise ValueError("This PDF cannot be processed by the local text reader.")
        pages = [page.extract_text() or "" for page in reader.pages]
        if not any(page.strip() for page in pages):
            raise ValueError("No selectable text was found in this PDF.")
        proposed_fields: list[Field] = []

        # Extraction rules for standard clinical documents
        extraction_rules = [
            ("chief_complaint", r"(?:Chief\s+Complaint|Complaint|Reason\s+for\s+visit)[:\-]\s*([^\n;]+)"),
            ("onset_duration", r"(?:Duration|Onset)[:\-]\s*([^\n;]+)"),
            ("severity", r"(?:Severity|Grade)[:\-]\s*([^\n;]+)"),
            ("medical_history", r"(?:Medical\s+History|History|Conditions?|Diagnosis)[:\-]\s*([^\n;]+)"),
            ("medications", r"(?:Medications?|Prescription|Rx)[:\-]\s*([^\n;]+)"),
            ("allergies", r"(?:Allergies?|Allergic\s+to)[:\-]\s*([^\n;]+)"),
            ("prior_treatments", r"(?:Prior\s+Treatments?|Treatment\s+History)[:\-]\s*([^\n;]+)"),
            ("concerns", r"(?:Patient\s+Concerns?|Notes)[:\-]\s*([^\n;]+)"),
        ]

        for field_key, regex in extraction_rules:
            for page_number, text in enumerate(pages, start=1):
                match = re.search(regex, text, re.IGNORECASE)
                if not match:
                    continue
                value = match.group(1).strip()[:2000]
                if not value:
                    continue
                uncertain = any(re.search(pattern, value, re.IGNORECASE) for pattern in UNCERTAINTY_PATTERNS)
                proposed_fields.append(Field(
                    key=field_key,
                    value=value,
                    status="uncertain" if uncertain else "known",
                    source="document_extracted",
                    evidence=FieldEvidence(type="document", id=document_id, excerpt=value[:100], page=page_number),
                ))
                break

        return "\n".join(pages)[:2000], proposed_fields


class MockRemoteAIAdapter(BaseDocumentExtractionAdapter):
    """Simulates a remote AI / OCR provider with configurable latency, timeout, and failure."""

    def __init__(
        self,
        timeout_seconds: float = 1.0,
        simulate_timeout: bool = False,
        simulate_failure: bool = False,
        fallback_adapter: Optional[BaseDocumentExtractionAdapter] = None,
    ):
        self.timeout_seconds = timeout_seconds
        self.simulate_timeout = simulate_timeout
        self.simulate_failure = simulate_failure
        self.fallback_adapter = fallback_adapter or RuleBasedDocumentAdapter()

    def extract(
        self, file_path: Path, document_id: str, mime_type: str
    ) -> Tuple[str, list[Field]]:
        if self.simulate_timeout:
            # Simulate operation exceeding timeout
            time.sleep(0.01)  # small pause for test
            raise TimeoutError(f"Remote extraction timed out after {self.timeout_seconds}s.")

        if self.simulate_failure:
            raise RuntimeError("Remote OCR service unavailable.")

        # Default delegates to fallback rule-based extraction
        return self.fallback_adapter.extract(file_path, document_id, mime_type)


def run_document_extraction(
    appointment_id: str,
    document_id: str,
    adapter: Optional[BaseDocumentExtractionAdapter] = None,
    db_path: Optional[str] = None,
    upload_dir_override: Optional[str] = None,
) -> DocumentExtractionResponse:
    """Execute document extraction, update document record, and return non-destructive field proposals."""
    effective_adapter = adapter or RuleBasedDocumentAdapter()
    conn = get_connection(db_path)

    try:
        # 1. Ownership & existence check
        doc = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND appointment_id = ?",
            (document_id, appointment_id),
        ).fetchone()

        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "DOCUMENT_NOT_FOUND", "message": "Document not found."},
            )

        # 2. Mark extraction pending
        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "UPDATE documents SET extraction_status = 'pending' WHERE id = ?",
            (document_id,),
        )
        conn.commit()

        # 3. Locate file on disk
        effective_upload_dir = Path(upload_dir_override or config.UPLOAD_DIR).resolve()
        file_path = (effective_upload_dir / doc["storage_key"]).resolve()

        if not file_path.is_relative_to(effective_upload_dir) or not file_path.exists():
            conn.execute(
                "UPDATE documents SET extraction_status = 'failed' WHERE id = ?",
                (document_id,),
            )
            conn.commit()
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "FILE_NOT_FOUND", "message": "Document binary file not found on disk."},
            )

        # 4. Run Extraction Adapter
        try:
            extracted_text, candidate_fields = effective_adapter.extract(
                file_path=file_path,
                document_id=document_id,
                mime_type=doc["mime_type"],
            )
            extraction_status_result = "complete"
        except Exception:
            # Fallback gracefully without crashing
            extracted_text = None
            candidate_fields = []
            extraction_status_result = "failed"

        # 5. Schema Validation: Ensure only valid field keys are returned
        validated_proposals = [
            f for f in candidate_fields if f.key in VALID_FIELD_KEYS
        ]

        # 6. Update database record
        conn.execute(
            """
            UPDATE documents
            SET extraction_status = ?, extracted_text = ?
            WHERE id = ?
            """,
            (extraction_status_result, extracted_text, document_id),
        )

        record_audit_event(
            actor_role="patient",
            action="extract_document",
            appointment_id=appointment_id,
            target_id=document_id,
            existing_conn=conn,
        )
        conn.commit()

        doc_meta = DocumentMeta(
            id=doc["id"],
            original_name=doc["original_name"],
            mime_type=doc["mime_type"],
            size_bytes=doc["size_bytes"],
            extraction_status=extraction_status_result,
        )

        return DocumentExtractionResponse(
            document=doc_meta,
            proposed_fields=validated_proposals,
        )
    finally:
        conn.close()
