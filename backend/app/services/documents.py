"""MediBrief AI Document Service.

Handles secure file validation, magic byte content inspection, randomized storage,
metadata persistence, revision increment, and authorized retrieval.
Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md, 07_DATA_MODELS.md, and 09_AI_CODING_RULES.md.
"""

import os
import re
import uuid
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Tuple
from fastapi import HTTPException, status

import app.config as config
from app.db.schema import get_connection
from app.db.repository import get_intake_state, record_audit_event
from app.schemas import DocumentMeta, DocumentUploadResponse


MAGIC_SIGNATURES = [
    (b"%PDF", "application/pdf"),
    (b"\x89PNG\r\n\x1a\n", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
]

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB
MAX_DOCUMENTS_PER_APPOINTMENT = 3


def detect_mime_type_from_content(content: bytes) -> str:
    """Validate and detect file MIME type from magic bytes."""
    for magic, mime_type in MAGIC_SIGNATURES:
        if content.startswith(magic):
            return mime_type
    raise HTTPException(
        status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        detail={
            "code": "UNSUPPORTED_MEDIA_TYPE",
            "message": "Only PDF, JPEG, and PNG files are accepted by content inspection.",
        },
    )


def sanitize_filename(filename: Optional[str]) -> str:
    """Sanitize original filename to prevent path traversal or unsafe characters."""
    if not filename:
        return "document"
    base = Path(filename).name
    # Strip dangerous characters, but keep alphanumeric, dot, dash, underscore
    sanitized = re.sub(r"[^\w.\-]", "_", base)
    sanitized = sanitized.strip("._")
    return sanitized if sanitized else "document"


def upload_patient_document(
    appointment_id: str,
    file_content: bytes,
    original_filename: str,
    expected_revision: int,
    session_id: str,
    idempotency_key: Optional[str] = None,
    db_path: Optional[str] = None,
    upload_dir_override: Optional[str] = None,
) -> DocumentUploadResponse:
    """Validate and upload a document for a patient appointment."""
    # 1. Size Validation
    if len(file_content) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty."},
        )

    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail={
                "code": "PAYLOAD_TOO_LARGE",
                "message": "File exceeds maximum permitted size of 10MB.",
            },
        )

    # 2. Content & MIME Inspection
    detected_mime = detect_mime_type_from_content(file_content)

    # 3. Compute Content Hash for Idempotency
    content_sha256 = hashlib.sha256(file_content).hexdigest()
    request_hash = f"{expected_revision}:{content_sha256}"

    conn = get_connection(db_path)
    try:
        with conn:
            # 4. Check Idempotency Record
            if idempotency_key:
                cached = conn.execute(
                    """
                    SELECT request_hash, response_json FROM idempotency_records
                    WHERE session_id = ? AND route = '/patient/documents' AND key = ?
                    """,
                    (session_id, idempotency_key),
                ).fetchone()
                if cached:
                    if cached["request_hash"] != request_hash:
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail={
                                "code": "IDEMPOTENCY_CONFLICT",
                                "message": "Idempotency key has already been used with different document payload.",
                            },
                        )
                    data = json.loads(cached["response_json"])
                    return DocumentUploadResponse(**data)

            # 5. Appointment Existence & Status Gates
            appt = conn.execute(
                "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
            ).fetchone()
            if not appt:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
                )

            intake = conn.execute(
                "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
            ).fetchone()
            if not intake:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "INTAKE_NOT_FOUND", "message": "Intake not found."},
                )

            # Check if brief is confirmed or already shared/verified/withdrawn
            if (
                intake["confirmed_revision"] is not None
                or appt["status"] in ("CONFIRMED", "SHARED", "VERIFIED", "WITHDRAWN")
            ):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "STATE_CONFLICT",
                        "message": "Documents can only be uploaded before brief confirmation.",
                    },
                )

            # Check Revision
            if expected_revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "STALE_REVISION",
                        "message": f"Stale revision. Current revision is {intake['revision']}.",
                    },
                )

            # 6. Check Document Count (Max 3)
            doc_count_row = conn.execute(
                "SELECT COUNT(*) as cnt FROM documents WHERE appointment_id = ?",
                (appointment_id,),
            ).fetchone()
            if doc_count_row and doc_count_row["cnt"] >= MAX_DOCUMENTS_PER_APPOINTMENT:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "MAX_DOCUMENTS_EXCEEDED",
                        "message": "Maximum of 3 documents per appointment exceeded.",
                    },
                )

            # 7. Safe Storage
            clean_original_name = sanitize_filename(original_filename)
            doc_id = f"doc_{uuid.uuid4().hex[:12]}"
            ext = ".pdf" if detected_mime == "application/pdf" else (".png" if detected_mime == "image/png" else ".jpg")
            random_key = f"{doc_id}_{uuid.uuid4().hex[:8]}{ext}"

            effective_upload_dir = Path(upload_dir_override or config.UPLOAD_DIR).resolve()
            effective_upload_dir.mkdir(parents=True, exist_ok=True)
            storage_path = (effective_upload_dir / random_key).resolve()

            # Prevent Path Traversal
            if not storage_path.is_relative_to(effective_upload_dir):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"code": "INVALID_PATH", "message": "Unsafe storage path generated."},
                )

            # Write file to disk
            with open(storage_path, "wb") as f:
                f.write(file_content)

            # 8. Record in Database
            now_iso = datetime.now(timezone.utc).isoformat()
            conn.execute(
                """
                INSERT INTO documents (
                    id, appointment_id, original_name, storage_key, mime_type,
                    size_bytes, extraction_status, extracted_text, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'not_requested', NULL, ?)
                """,
                (
                    doc_id,
                    appointment_id,
                    clean_original_name,
                    random_key,
                    detected_mime,
                    len(file_content),
                    now_iso,
                ),
            )

            # 9. Increment Revision
            conn.execute(
                "UPDATE intakes SET revision = revision + 1, updated_at = ? WHERE appointment_id = ?",
                (now_iso, appointment_id),
            )

            record_audit_event(
                actor_role="patient",
                action="upload_document",
                appointment_id=appointment_id,
                target_id=doc_id,
                existing_conn=conn,
            )

            doc_meta = DocumentMeta(
                id=doc_id,
                original_name=clean_original_name,
                mime_type=detected_mime,
                size_bytes=len(file_content),
                extraction_status="not_requested",
            )
    finally:
        conn.close()

    updated_state = get_intake_state(appointment_id, db_path=db_path)
    if not updated_state:
        raise RuntimeError("Failed to retrieve updated intake state after document upload.")

    response_data = DocumentUploadResponse(
        document=doc_meta,
        state=updated_state,
    )

    # 10. Store Idempotency Record if key provided
    if idempotency_key:
        save_conn = get_connection(db_path)
        try:
            with save_conn:
                save_conn.execute(
                    """
                    INSERT INTO idempotency_records (session_id, route, key, request_hash, response_status, response_json, created_at)
                    VALUES (?, '/patient/documents', ?, ?, 201, ?, ?)
                    """,
                    (session_id, idempotency_key, request_hash, json.dumps(response_data.model_dump()), now_iso),
                )
        finally:
            save_conn.close()

    return response_data


def get_patient_document_file(
    appointment_id: str,
    document_id: str,
    db_path: Optional[str] = None,
    upload_dir_override: Optional[str] = None,
) -> Tuple[Path, str, str]:
    """Retrieve document file for authenticated patient. Returns (file_path, original_name, mime_type)."""
    conn = get_connection(db_path)
    try:
        # Cross-appointment isolation: must belong to appointment_id
        doc = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND appointment_id = ?",
            (document_id, appointment_id),
        ).fetchone()
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "DOCUMENT_NOT_FOUND", "message": "Document not found."},
            )

        effective_upload_dir = Path(upload_dir_override or config.UPLOAD_DIR).resolve()
        file_path = (effective_upload_dir / doc["storage_key"]).resolve()
        if not file_path.is_relative_to(effective_upload_dir) or not file_path.exists():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "FILE_NOT_FOUND", "message": "Document binary file not found on disk."},
            )

        record_audit_event(
            actor_role="patient",
            action="download_document",
            appointment_id=appointment_id,
            target_id=document_id,
            existing_conn=conn,
        )
        conn.commit()

        return file_path, doc["original_name"], doc["mime_type"]
    finally:
        conn.close()


def get_staff_document_file(
    appointment_id: str,
    document_id: str,
    db_path: Optional[str] = None,
    upload_dir_override: Optional[str] = None,
) -> Tuple[Path, str, str]:
    """Retrieve document file for authenticated staff. Enforces pre-share and withdrawal barriers."""
    conn = get_connection(db_path)
    try:
        appt = conn.execute(
            "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
        ).fetchone()
        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
            )

        # Enforce pre-share privacy and withdrawal rules
        appt_status = appt["status"]
        if appt_status == "WITHDRAWN":
            record_audit_event(
                actor_role="staff",
                action="denied_access_withdrawn",
                appointment_id=appointment_id,
                target_id=document_id,
                existing_conn=conn,
            )
            conn.commit()
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN_WITHDRAWN",
                    "message": "Patient has withdrawn consent for this record.",
                },
            )

        if appt_status not in ("SHARED", "VERIFIED"):
            record_audit_event(
                actor_role="staff",
                action="denied_access_pre_share",
                appointment_id=appointment_id,
                target_id=document_id,
                existing_conn=conn,
            )
            conn.commit()
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "PRE_SHARE_FORBIDDEN",
                    "message": "Appointment documents are not accessible prior to patient consent and sharing.",
                },
            )

        # Cross-appointment isolation
        doc = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND appointment_id = ?",
            (document_id, appointment_id),
        ).fetchone()
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "DOCUMENT_NOT_FOUND", "message": "Document not found."},
            )

        effective_upload_dir = Path(upload_dir_override or config.UPLOAD_DIR).resolve()
        file_path = (effective_upload_dir / doc["storage_key"]).resolve()
        if not file_path.is_relative_to(effective_upload_dir) or not file_path.exists():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "FILE_NOT_FOUND", "message": "Document binary file not found on disk."},
            )

        record_audit_event(
            actor_role="staff",
            action="download_document",
            appointment_id=appointment_id,
            target_id=document_id,
            existing_conn=conn,
        )
        conn.commit()

        return file_path, doc["original_name"], doc["mime_type"]
    finally:
        conn.close()
