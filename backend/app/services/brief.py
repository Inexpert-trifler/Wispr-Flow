"""Service for Patient Brief Generation, Corrections, Confirmation, Consented Sharing, Withdrawal & Doctor Verification.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md.
"""

import json
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import HTTPException, status

import app.config as config
from app.db.schema import get_connection
from app.db.repository import record_audit_event
from app.schemas import (
    Brief,
    Field,
    FieldEvidence,
    CorrectionRequest,
    ShareBriefRequest,
    ShareBriefResponse,
    WithdrawResponse,
    VerifyBriefRequest,
    VerifyBriefResponse,
    ReviewAmendment,
)
from app.services.state_machine import validate_transition

ALL_CLINICAL_FIELD_KEYS = [
    "chief_complaint",
    "onset_duration",
    "severity",
    "medical_history",
    "medications",
    "allergies",
]


def format_patient_summary(fields: list[Field]) -> str:
    """Generates a deterministic narrative patient summary from captured fields."""
    parts = []
    field_dict = {f.key: f for f in fields}

    cc = field_dict.get("chief_complaint")
    if cc and cc.value:
        parts.append(f"Chief Complaint: {cc.value}")
    else:
        parts.append("Chief Complaint: Not reported")

    onset = field_dict.get("onset_duration")
    if onset and onset.value:
        parts.append(f"Onset & Duration: {onset.value}")

    sev = field_dict.get("severity")
    if sev and sev.value:
        parts.append(f"Severity: {sev.value}")

    hx = field_dict.get("medical_history")
    if hx and hx.value:
        parts.append(f"Past History: {hx.value}")

    meds = field_dict.get("medications")
    if meds and meds.value:
        parts.append(f"Current Medications: {meds.value}")

    alg = field_dict.get("allergies")
    if alg and alg.value:
        parts.append(f"Allergies: {alg.value}")

    return ". ".join(parts) + "."


def get_patient_brief(
    appointment_id: str,
    db_path: Optional[str] = None,
) -> Brief:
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

        intake = conn.execute(
            "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
        ).fetchone()
        if not intake:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "INTAKE_NOT_FOUND", "message": "Intake not found."},
            )

        # Fetch current fields
        field_rows = conn.execute(
            "SELECT * FROM fields WHERE appointment_id = ?", (appointment_id,)
        ).fetchall()

        fields = []
        for f in field_rows:
            ev = None
            if f["evidence_type"] and f["evidence_id"]:
                ev = FieldEvidence(
                    type=f["evidence_type"],
                    id=f["evidence_id"],
                    excerpt=f["evidence_excerpt"] or "",
                    page=f["evidence_page"],
                )
            fields.append(
                Field(
                    key=f["field_key"],
                    value=f["value"],
                    status=f["status"],
                    source=f["source"],
                    evidence=ev,
                )
            )

        # Identify missing or unknown fields
        captured_keys = {f.key for f in fields if f.status == "known" and f.value}
        missing_fields = [k for k in ALL_CLINICAL_FIELD_KEYS if k not in captured_keys]

        patient_summary = format_patient_summary(fields)

        return Brief(
            appointment_id=appointment_id,
            revision=intake["revision"],
            fields=fields,
            patient_summary=patient_summary,
            missing_fields=missing_fields,
            confirmed_revision=intake["confirmed_revision"],
            shared_revision=intake["shared_revision"],
        )
    finally:
        conn.close()


def submit_patient_correction(
    appointment_id: str,
    req: CorrectionRequest,
    db_path: Optional[str] = None,
) -> Brief:
    conn = get_connection(db_path)
    try:
        with conn:
            appt = conn.execute(
                "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
            ).fetchone()
            if not appt:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
                )

            # Cannot correct after sharing
            if appt["status"] in ("SHARED", "VERIFIED"):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "CANNOT_CORRECT_SHARED",
                        "message": "Cannot correct brief after it has been shared with medical staff.",
                    },
                )
            if appt["status"] == "WITHDRAWN":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "APPOINTMENT_WITHDRAWN", "message": "Cannot correct a withdrawn appointment."},
                )

            intake = conn.execute(
                "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
            ).fetchone()
            if not intake:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "INTAKE_NOT_FOUND", "message": "Intake not found."},
                )

            # Revision check
            if req.expected_revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "STALE_REVISION", "message": "Reload and confirm the current brief."},
                )

            now_iso = datetime.now(timezone.utc).isoformat()
            msg_id = f"msg-corr-{secrets.token_hex(4)}"
            clean_val = req.value.strip() if req.value else None
            field_val = clean_val if req.status != "unknown" else None

            # 1. Preserve correction as message evidence
            correction_text = f"Correction to {req.field_key}: {field_val if field_val else 'unknown'}"
            conn.execute(
                """
                INSERT INTO messages (id, appointment_id, role, question_id, text, input_mode, client_request_id, created_at)
                VALUES (?, ?, 'patient', NULL, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    appointment_id,
                    correction_text,
                    req.input_mode,
                    req.client_request_id,
                    now_iso,
                ),
            )

            # 2. Upsert into fields table
            existing_f = conn.execute(
                "SELECT id FROM fields WHERE appointment_id = ? AND field_key = ?",
                (appointment_id, req.field_key),
            ).fetchone()

            if existing_f:
                conn.execute(
                    """
                    UPDATE fields
                    SET value = ?, status = ?, source = 'patient_reported',
                        evidence_type = 'message', evidence_id = ?, evidence_excerpt = ?,
                        updated_revision = ?
                    WHERE id = ?
                    """,
                    (
                        field_val,
                        req.status,
                        msg_id,
                        correction_text[:100],
                        intake["revision"] + 1,
                        existing_f["id"],
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO fields (id, appointment_id, field_key, value, status, source, evidence_type, evidence_id, evidence_excerpt, updated_revision, created_at)
                    VALUES (?, ?, ?, ?, ?, 'patient_reported', 'message', ?, ?, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        appointment_id,
                        req.field_key,
                        field_val,
                        req.status,
                        msg_id,
                        correction_text[:100],
                        intake["revision"] + 1,
                        now_iso,
                    ),
                )

            # 3. Bump revision, clear confirmation, revert status to DRAFT if CONFIRMED
            conn.execute(
                """
                UPDATE intakes
                SET revision = revision + 1, confirmed_revision = NULL, updated_at = ?
                WHERE appointment_id = ?
                """,
                (now_iso, appointment_id),
            )

            if appt["status"] == "CONFIRMED":
                conn.execute(
                    "UPDATE appointments SET status = 'DRAFT' WHERE id = ?",
                    (appointment_id,),
                )

            record_audit_event(
                actor_role="patient",
                action="submit_correction",
                appointment_id=appointment_id,
                target_id=req.field_key,
                existing_conn=conn,
            )
    finally:
        conn.close()

    return get_patient_brief(appointment_id, db_path=db_path)


def confirm_patient_brief(
    appointment_id: str,
    revision: int,
    db_path: Optional[str] = None,
) -> Brief:
    conn = get_connection(db_path)
    try:
        with conn:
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

            # Revision check
            if revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "STALE_REVISION", "message": "Reload and confirm the current brief."},
                )

            # Urgent acknowledgement check
            if intake["urgent_flag"] and not intake["urgent_acknowledged"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "URGENT_UNACKNOWLEDGED",
                        "message": "Urgent symptoms detected. Please acknowledge the urgent advisory before confirming.",
                    },
                )

            now_iso = datetime.now(timezone.utc).isoformat()

            # Generate immutable snapshot of brief
            brief = get_patient_brief(appointment_id, db_path=db_path)
            fields_json = json.dumps([f.model_dump() for f in brief.fields])
            missing_json = json.dumps(brief.missing_fields)

            # Insert immutable brief record
            conn.execute(
                """
                INSERT OR REPLACE INTO briefs (id, appointment_id, revision, fields_json, patient_summary, missing_fields_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    appointment_id,
                    revision,
                    fields_json,
                    brief.patient_summary,
                    missing_json,
                    now_iso,
                ),
            )

            # Set confirmed_revision in intake
            conn.execute(
                "UPDATE intakes SET confirmed_revision = ?, updated_at = ? WHERE appointment_id = ?",
                (revision, now_iso, appointment_id),
            )

            # Transition appointment status to CONFIRMED
            validate_transition(appt["status"], "CONFIRMED")
            conn.execute(
                "UPDATE appointments SET status = 'CONFIRMED' WHERE id = ?",
                (appointment_id,),
            )

            record_audit_event(
                actor_role="patient",
                action="confirm_brief",
                appointment_id=appointment_id,
                existing_conn=conn,
            )
    finally:
        conn.close()

    return get_patient_brief(appointment_id, db_path=db_path)


def share_patient_brief(
    appointment_id: str,
    req: ShareBriefRequest,
    idempotency_key: Optional[str] = None,
    session_id: Optional[str] = None,
    db_path: Optional[str] = None,
) -> ShareBriefResponse:
    if not req.consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "CONSENT_REQUIRED", "message": "Explicit patient consent is required to share brief."},
        )

    conn = get_connection(db_path)
    try:
        with conn:
            # Check Idempotency Record
            if idempotency_key and session_id:
                cached = conn.execute(
                    "SELECT response_json FROM idempotency_records WHERE session_id = ? AND route = '/patient/brief/share' AND key = ?",
                    (session_id, idempotency_key),
                ).fetchone()
                if cached:
                    return ShareBriefResponse(**json.loads(cached["response_json"]))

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

            # Brief must be confirmed at the matching revision
            if intake["confirmed_revision"] is None or intake["confirmed_revision"] != req.revision:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "CONFIRMATION_REQUIRED", "message": "Brief must be confirmed before sharing."},
                )

            now_iso = datetime.now(timezone.utc).isoformat()

            # Record share consent
            conn.execute(
                """
                INSERT INTO consents (id, appointment_id, kind, granted, policy_version, brief_revision, created_at)
                VALUES (?, ?, 'share', 1, ?, ?, ?)
                """,
                (str(uuid.uuid4()), appointment_id, config.POLICY_VERSION, req.revision, now_iso),
            )

            # Update shared_revision
            conn.execute(
                "UPDATE intakes SET shared_revision = ?, updated_at = ? WHERE appointment_id = ?",
                (req.revision, now_iso, appointment_id),
            )

            # Transition appointment status to SHARED
            validate_transition(appt["status"], "SHARED")
            conn.execute(
                "UPDATE appointments SET status = 'SHARED' WHERE id = ?",
                (appointment_id,),
            )

            res = ShareBriefResponse(
                appointment_id=appointment_id,
                status="SHARED",
                shared_revision=req.revision,
            )

            # Save idempotency record
            if idempotency_key and session_id:
                conn.execute(
                    """
                    INSERT INTO idempotency_records (session_id, route, key, request_hash, response_status, response_json, created_at)
                    VALUES (?, '/patient/brief/share', ?, ?, 200, ?, ?)
                    """,
                    (session_id, idempotency_key, str(req.revision), json.dumps(res.model_dump()), now_iso),
                )

            record_audit_event(
                actor_role="patient",
                action="share_brief",
                appointment_id=appointment_id,
                existing_conn=conn,
            )

            return res
    finally:
        conn.close()


def withdraw_patient_brief(
    appointment_id: str,
    db_path: Optional[str] = None,
) -> WithdrawResponse:
    conn = get_connection(db_path)
    try:
        with conn:
            appt = conn.execute(
                "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
            ).fetchone()
            if not appt:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
                )

            if appt["status"] == "VERIFIED":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "CANNOT_WITHDRAW_VERIFIED", "message": "Cannot withdraw brief after doctor verification."},
                )

            if appt["status"] == "WITHDRAWN":
                return WithdrawResponse(status="WITHDRAWN")

            now_iso = datetime.now(timezone.utc).isoformat()

            # Record withdrawal consent event
            conn.execute(
                """
                INSERT INTO consents (id, appointment_id, kind, granted, policy_version, created_at)
                VALUES (?, ?, 'share', 0, ?, ?)
                """,
                (str(uuid.uuid4()), appointment_id, config.POLICY_VERSION, now_iso),
            )

            validate_transition(appt["status"], "WITHDRAWN")
            conn.execute(
                "UPDATE appointments SET status = 'WITHDRAWN' WHERE id = ?",
                (appointment_id,),
            )

            record_audit_event(
                actor_role="patient",
                action="withdraw_brief",
                appointment_id=appointment_id,
                existing_conn=conn,
            )

            return WithdrawResponse(status="WITHDRAWN")
    finally:
        conn.close()


def verify_doctor_review(
    appointment_id: str,
    req: VerifyBriefRequest,
    staff_session_id: str,
    idempotency_key: Optional[str] = None,
    db_path: Optional[str] = None,
) -> VerifyBriefResponse:
    conn = get_connection(db_path)
    try:
        with conn:
            # Check Idempotency Record
            if idempotency_key:
                cached = conn.execute(
                    "SELECT response_json FROM idempotency_records WHERE session_id = ? AND route = '/staff/verify' AND key = ?",
                    (staff_session_id, idempotency_key),
                ).fetchone()
                if cached:
                    return VerifyBriefResponse(**json.loads(cached["response_json"]))

            appt = conn.execute(
                "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
            ).fetchone()
            if not appt:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
                )

            if appt["status"] == "WITHDRAWN":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "APPOINTMENT_WITHDRAWN", "message": "Cannot verify a withdrawn appointment."},
                )

            if appt["status"] == "VERIFIED":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "ALREADY_VERIFIED", "message": "Appointment has already been verified."},
                )

            if appt["status"] != "SHARED":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "NOT_SHARED", "message": "Cannot verify appointment before patient shares."},
                )

            intake = conn.execute(
                "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
            ).fetchone()
            if not intake:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "INTAKE_NOT_FOUND", "message": "Intake not found."},
                )

            # Brief revision check
            if req.brief_revision != intake["shared_revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={"code": "STALE_REVISION", "message": "Brief revision does not match the shared revision."},
                )

            # Amendment rationale check: rationale is mandatory on every amendment
            for amendment in req.amendments:
                if not amendment.rationale or not amendment.rationale.strip():
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail={"code": "RATIONALE_REQUIRED", "message": "Rationale is required for every clinical amendment."},
                    )

            now_iso = datetime.now(timezone.utc).isoformat()
            amendments_data = [a.model_dump() for a in req.amendments]

            # Store doctor review without modifying original patient brief or messages
            conn.execute(
                """
                INSERT INTO reviews (id, appointment_id, brief_revision, staff_session_id, review_revision, amendments_json, status, created_at)
                VALUES (?, ?, ?, ?, 1, ?, 'verified', ?)
                """,
                (
                    str(uuid.uuid4()),
                    appointment_id,
                    req.brief_revision,
                    staff_session_id,
                    json.dumps(amendments_data),
                    now_iso,
                ),
            )

            # Transition appointment status to VERIFIED
            validate_transition(appt["status"], "VERIFIED")
            conn.execute(
                "UPDATE appointments SET status = 'VERIFIED' WHERE id = ?",
                (appointment_id,),
            )

            res = VerifyBriefResponse(
                status="VERIFIED",
                review_revision=1,
                verified_at=now_iso,
            )

            if idempotency_key:
                conn.execute(
                    """
                    INSERT INTO idempotency_records (session_id, route, key, request_hash, response_status, response_json, created_at)
                    VALUES (?, '/staff/verify', ?, ?, 200, ?, ?)
                    """,
                    (staff_session_id, idempotency_key, str(req.brief_revision), json.dumps(res.model_dump()), now_iso),
                )

            record_audit_event(
                actor_role="staff",
                action="verify_appointment",
                appointment_id=appointment_id,
                existing_conn=conn,
            )

            return res
    finally:
        conn.close()
