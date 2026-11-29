"""Deterministic clinical intake service for MediBrief AI.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md.
Conservative, evidence-grounded field capture; no diagnosis or prescription.
"""

import json
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional, Tuple
from fastapi import HTTPException, status
import app.config as config
from app.db.schema import get_connection
from app.db.repository import get_intake_state, record_audit_event
from app.schemas import (
    IntakeState,
    SubmitAnswerRequest,
    SkipQuestionRequest,
    UrgentAckRequest,
    Question,
    Field,
    FieldEvidence,
)
from app.services.questions import CLINICAL_QUESTIONS
from app.services.state_machine import validate_transition

URGENT_KEYWORDS = [
    "chest pain",
    "heart attack",
    "shortness of breath",
    "breathless",
    "difficulty breathing",
    "saans phoolna",
    "saans lene me dikkat",
    "chhati me dard",
    "fainted",
    "unconscious",
    "heavy bleeding",
    "severe dizziness",
]

UNCERTAIN_KEYWORDS = [
    "not sure",
    "dont know",
    "don't know",
    "unsure",
    "maybe",
    "i think",
    "pata nahi",
    "gothilla",
    "not certain",
    "cant remember",
    "can't remember",
    "perhaps",
]


def check_urgent_symptoms(text: str) -> bool:
    lower = text.lower()
    return any(kw in lower for kw in URGENT_KEYWORDS)


def check_uncertainty(text: str) -> bool:
    lower = text.lower()
    return any(kw in lower for kw in UNCERTAIN_KEYWORDS)


def get_question_by_id(language: str, question_id: str) -> Optional[Question]:
    q_list = CLINICAL_QUESTIONS.get(language, CLINICAL_QUESTIONS["en-IN"])
    return next((q for q in q_list if q.id == question_id), None)


def get_next_question_info(
    language: str, current_question_id: str
) -> Tuple[Optional[Question], bool]:
    q_list = CLINICAL_QUESTIONS.get(language, CLINICAL_QUESTIONS["en-IN"])
    curr_idx = -1
    for i, q in enumerate(q_list):
        if q.id == current_question_id:
            curr_idx = i
            break
    if curr_idx >= 0 and curr_idx + 1 < len(q_list):
        return q_list[curr_idx + 1], False
    return None, True


def submit_patient_answer(
    appointment_id: str,
    req: SubmitAnswerRequest,
    db_path: Optional[str] = None,
) -> IntakeState:
    clean_text = req.text.strip()
    if not clean_text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "TEXT_REQUIRED", "message": "Response text cannot be empty."},
        )
    if len(clean_text) > 2000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "TEXT_TOO_LONG", "message": "Response text cannot exceed 2000 characters."},
        )

    conn = get_connection(db_path)
    try:
        with conn:
            # 1. Fetch current appointment and intake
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

            # 2. Check Idempotency / Retry via client_request_id
            existing_msg = conn.execute(
                """
                SELECT * FROM messages
                WHERE appointment_id = ? AND client_request_id = ?
                """,
                (appointment_id, req.client_request_id),
            ).fetchone()

            if existing_msg:
                # Same payload -> return current intake state idempotently
                if (
                    existing_msg["question_id"] == req.question_id
                    and existing_msg["text"] == clean_text
                ):
                    state = get_intake_state(appointment_id, db_path=db_path)
                    if state:
                        return state
                # Conflicting payload
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "IDEMPOTENCY_CONFLICT",
                        "message": "A message with this client_request_id already exists with different content.",
                    },
                )

            # 3. Revision Check
            if req.expected_revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "STALE_REVISION",
                        "message": "Reload and confirm the current brief.",
                    },
                )

            # 4. Question Validation
            if not intake["question_id"] or req.question_id != intake["question_id"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "QUESTION_MISMATCH",
                        "message": "Submitted question_id does not match the current intake question.",
                    },
                )

            current_q = get_question_by_id(intake["language"], req.question_id)
            if not current_q:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"code": "INVALID_QUESTION", "message": "Unknown question ID."},
                )

            now_iso = datetime.now(timezone.utc).isoformat()
            msg_id = f"msg-{secrets.token_hex(4)}"

            # 5. Insert patient message
            conn.execute(
                """
                INSERT INTO messages (id, appointment_id, role, question_id, text, input_mode, client_request_id, created_at)
                VALUES (?, ?, 'patient', ?, ?, ?, ?, ?)
                """,
                (
                    msg_id,
                    appointment_id,
                    req.question_id,
                    clean_text,
                    req.input_mode,
                    req.client_request_id,
                    now_iso,
                ),
            )

            # 6. Extract field evidence
            field_key = current_q.field_key
            is_uncertain = check_uncertainty(clean_text)
            field_status = "uncertain" if is_uncertain else "known"

            # Upsert into fields table
            existing_field = conn.execute(
                "SELECT id FROM fields WHERE appointment_id = ? AND field_key = ?",
                (appointment_id, field_key),
            ).fetchone()

            if existing_field:
                conn.execute(
                    """
                    UPDATE fields
                    SET value = ?, status = ?, source = 'patient_reported',
                        evidence_type = 'message', evidence_id = ?, evidence_excerpt = ?,
                        updated_revision = ?
                    WHERE id = ?
                    """,
                    (
                        clean_text,
                        field_status,
                        msg_id,
                        clean_text[:100],
                        intake["revision"] + 1,
                        existing_field["id"],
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
                        field_key,
                        clean_text,
                        field_status,
                        msg_id,
                        clean_text[:100],
                        intake["revision"] + 1,
                        now_iso,
                    ),
                )

            # 7. Check urgent symptoms
            is_urgent = check_urgent_symptoms(clean_text)
            new_urgent_flag = 1 if (intake["urgent_flag"] or is_urgent) else 0

            # 8. Progression to next question
            next_q, is_last = get_next_question_info(intake["language"], req.question_id)
            next_q_id = None if is_last else next_q.id
            new_status = "DRAFT" if is_last else "INTAKE"

            # Transition appointment status if entering DRAFT
            if is_last and appt["status"] != "DRAFT":
                conn.execute(
                    "UPDATE appointments SET status = 'DRAFT' WHERE id = ?",
                    (appointment_id,),
                )

            # 9. Update intake revision and question
            conn.execute(
                """
                UPDATE intakes
                SET question_id = ?, revision = revision + 1,
                    urgent_flag = ?, updated_at = ?
                WHERE appointment_id = ?
                """,
                (next_q_id, new_urgent_flag, now_iso, appointment_id),
            )

            # 10. Minimal audit log
            record_audit_event(
                actor_role="patient",
                action="submit_answer",
                appointment_id=appointment_id,
                target_id=msg_id,
                existing_conn=conn,
            )
    finally:
        conn.close()

    state = get_intake_state(appointment_id, db_path=db_path)
    if not state:
        raise RuntimeError("Failed to retrieve intake state after submitting answer.")
    return state


def skip_patient_question(
    appointment_id: str,
    req: SkipQuestionRequest,
    db_path: Optional[str] = None,
) -> IntakeState:
    conn = get_connection(db_path)
    try:
        with conn:
            # 1. Fetch current appointment and intake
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

            # 2. Revision Check
            if req.expected_revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "STALE_REVISION",
                        "message": "Reload and confirm the current brief.",
                    },
                )

            # 3. Question Validation & Skippable Gate
            if not intake["question_id"] or req.question_id != intake["question_id"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "QUESTION_MISMATCH",
                        "message": "Submitted question_id does not match the current intake question.",
                    },
                )

            current_q = get_question_by_id(intake["language"], req.question_id)
            if not current_q:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={"code": "INVALID_QUESTION", "message": "Unknown question ID."},
                )

            if not current_q.skippable:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail={
                        "code": "QUESTION_NOT_SKIPPABLE",
                        "message": "This question is mandatory and cannot be skipped.",
                    },
                )

            now_iso = datetime.now(timezone.utc).isoformat()
            field_key = current_q.field_key

            # 4. Record unknown field
            existing_field = conn.execute(
                "SELECT id FROM fields WHERE appointment_id = ? AND field_key = ?",
                (appointment_id, field_key),
            ).fetchone()

            if existing_field:
                conn.execute(
                    """
                    UPDATE fields
                    SET value = NULL, status = 'unknown', source = 'patient_reported',
                        evidence_type = NULL, evidence_id = NULL, evidence_excerpt = NULL,
                        updated_revision = ?
                    WHERE id = ?
                    """,
                    (intake["revision"] + 1, existing_field["id"]),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO fields (id, appointment_id, field_key, value, status, source, updated_revision, created_at)
                    VALUES (?, ?, ?, NULL, 'unknown', 'patient_reported', ?, ?)
                    """,
                    (str(uuid.uuid4()), appointment_id, field_key, intake["revision"] + 1, now_iso),
                )

            # 5. Progression to next question
            next_q, is_last = get_next_question_info(intake["language"], req.question_id)
            next_q_id = None if is_last else next_q.id

            if is_last and appt["status"] != "DRAFT":
                conn.execute(
                    "UPDATE appointments SET status = 'DRAFT' WHERE id = ?",
                    (appointment_id,),
                )

            # 6. Update intake revision and question
            conn.execute(
                """
                UPDATE intakes
                SET question_id = ?, revision = revision + 1, updated_at = ?
                WHERE appointment_id = ?
                """,
                (next_q_id, now_iso, appointment_id),
            )

            # 7. Minimal audit log
            record_audit_event(
                actor_role="patient",
                action="skip_question",
                appointment_id=appointment_id,
                target_id=req.question_id,
                existing_conn=conn,
            )
    finally:
        conn.close()

    state = get_intake_state(appointment_id, db_path=db_path)
    if not state:
        raise RuntimeError("Failed to retrieve intake state after skipping question.")
    return state


def acknowledge_urgent_warning(
    appointment_id: str,
    req: UrgentAckRequest,
    db_path: Optional[str] = None,
) -> IntakeState:
    conn = get_connection(db_path)
    try:
        with conn:
            intake = conn.execute(
                "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
            ).fetchone()
            if not intake:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail={"code": "INTAKE_NOT_FOUND", "message": "Intake not found."},
                )

            if req.expected_revision is not None and req.expected_revision != intake["revision"]:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "STALE_REVISION",
                        "message": "Reload and confirm the current brief.",
                    },
                )

            now_iso = datetime.now(timezone.utc).isoformat()
            conn.execute(
                """
                UPDATE intakes
                SET urgent_acknowledged = 1, updated_at = ?
                WHERE appointment_id = ?
                """,
                (now_iso, appointment_id),
            )

            record_audit_event(
                actor_role="patient",
                action="acknowledge_urgent_warning",
                appointment_id=appointment_id,
                existing_conn=conn,
            )
    finally:
        conn.close()

    state = get_intake_state(appointment_id, db_path=db_path)
    if not state:
        raise RuntimeError("Failed to retrieve intake state after acknowledging urgent warning.")
    return state
