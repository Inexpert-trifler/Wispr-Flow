"""Database repository for appointments, sessions, intake state and consents.

Strictly aligned with project-kit/_ai_workspace/07_DATA_MODELS.md and 08_API_CONTRACTS.md
"""

import hashlib
import json
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, Tuple
import sqlite3

import app.config as config
from app.db.schema import get_connection
from app.schemas import (
    IntakeState,
    Question,
    Message,
    Field,
    FieldEvidence,
    DocumentMeta,
    UrgentState,
    AppointmentStatus,
    Language,
)
from app.services.questions import get_first_question, CLINICAL_QUESTIONS


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def generate_token_pair() -> Tuple[str, str, str]:
    """Generates (raw_token, token_hash, token_hint)."""
    # Generate user-friendly token e.g. TK-4819-2041 or 16-character alphanumeric
    random_part = secrets.token_hex(4).upper()
    random_part2 = secrets.token_hex(4).upper()
    raw_token = f"TK-{random_part}-{random_part2}"
    token_hash = hash_token(raw_token)
    token_hint = f"{raw_token[:6]}***"
    return raw_token, token_hash, token_hint


def create_appointment(
    db_path: Optional[str] = None,
    ttl_minutes: Optional[int] = None,
) -> dict:
    appt_id = str(uuid.uuid4())
    raw_token, token_hash, token_hint = generate_token_pair()
    now = datetime.now(timezone.utc)
    ttl = ttl_minutes if ttl_minutes is not None else config.APPOINTMENT_TOKEN_TTL_MINUTES
    expires_at = (now + timedelta(minutes=ttl)).isoformat()
    created_at = now.isoformat()

    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO appointments (id, token_hash, token_hint, status, expires_at, created_at)
                VALUES (?, ?, ?, 'ISSUED', ?, ?)
                """,
                (appt_id, token_hash, token_hint, expires_at, created_at),
            )
            # Log audit event
            conn.execute(
                """
                INSERT INTO audit_events (id, appointment_id, actor_role, action, created_at)
                VALUES (?, ?, 'staff', 'issue_appointment', ?)
                """,
                (str(uuid.uuid4()), appt_id, created_at),
            )
    finally:
        conn.close()

    return {
        "appointment_id": appt_id,
        "token": raw_token,
        "token_hint": token_hint,
        "expires_at": expires_at,
    }


def get_appointment_by_token_hash(
    token_hash: str, db_path: Optional[str] = None
) -> Optional[sqlite3.Row]:
    conn = get_connection(db_path)
    try:
        cur = conn.execute(
            "SELECT * FROM appointments WHERE token_hash = ?", (token_hash,)
        )
        return cur.fetchone()
    finally:
        conn.close()


def get_appointment_by_id(
    appointment_id: str, db_path: Optional[str] = None
) -> Optional[sqlite3.Row]:
    conn = get_connection(db_path)
    try:
        cur = conn.execute(
            "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
        )
        return cur.fetchone()
    finally:
        conn.close()


def create_session(
    role: str,
    appointment_id: Optional[str] = None,
    ttl_hours: Optional[int] = None,
    db_path: Optional[str] = None,
) -> Tuple[str, str]:
    """Creates a session and returns (raw_session_token, session_id)."""
    session_id = str(uuid.uuid4())
    raw_token = secrets.token_urlsafe(32)
    credential_hash = hash_token(raw_token)
    
    if ttl_hours is None:
        ttl_hours = (
            config.PATIENT_SESSION_TTL_HOURS
            if role == "patient"
            else config.STAFF_SESSION_TTL_HOURS
        )

    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(hours=ttl_hours)).isoformat()
    created_at = now.isoformat()

    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO sessions (id, appointment_id, role, credential_hash, expires_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (session_id, appointment_id, role, credential_hash, expires_at, created_at),
            )
    finally:
        conn.close()

    return raw_token, session_id


def get_session_by_token(
    raw_token: str, db_path: Optional[str] = None
) -> Optional[sqlite3.Row]:
    if not raw_token:
        return None
    credential_hash = hash_token(raw_token)
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection(db_path)
    try:
        cur = conn.execute(
            """
            SELECT * FROM sessions
            WHERE credential_hash = ?
              AND revoked_at IS NULL
              AND expires_at > ?
            """,
            (credential_hash, now_iso),
        )
        return cur.fetchone()
    finally:
        conn.close()


def revoke_session_by_token(raw_token: str, db_path: Optional[str] = None) -> bool:
    if not raw_token:
        return False
    credential_hash = hash_token(raw_token)
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection(db_path)
    try:
        with conn:
            cur = conn.execute(
                "UPDATE sessions SET revoked_at = ? WHERE credential_hash = ?",
                (now_iso, credential_hash),
            )
            return cur.rowcount > 0
    finally:
        conn.close()


def claim_appointment(
    appointment_id: str,
    language: Language,
    voice_consent: bool,
    staff_alert_consent: bool,
    db_path: Optional[str] = None,
) -> IntakeState:
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    first_q = get_first_question(language)

    welcome_msg_id = f"msg-{secrets.token_hex(4)}"

    conn = get_connection(db_path)
    try:
        with conn:
            # 1. Update appointment to INTAKE
            conn.execute(
                """
                UPDATE appointments
                SET status = 'INTAKE', claimed_at = ?
                WHERE id = ?
                """,
                (now_iso, appointment_id),
            )

            # 2. Insert intake record
            conn.execute(
                """
                INSERT INTO intakes (
                    appointment_id, language, question_id, revision,
                    confirmed_revision, shared_revision, urgent_flag, urgent_acknowledged, updated_at
                ) VALUES (?, ?, ?, 0, NULL, NULL, 0, 0, ?)
                """,
                (appointment_id, language, first_q.id, now_iso),
            )

            # 3. Insert consents
            consents_data = [
                (str(uuid.uuid4()), appointment_id, "intake_notice", 1, config.POLICY_VERSION, now_iso),
                (str(uuid.uuid4()), appointment_id, "voice_processing", 1 if voice_consent else 0, config.POLICY_VERSION, now_iso),
                (str(uuid.uuid4()), appointment_id, "staff_alert", 1 if staff_alert_consent else 0, config.POLICY_VERSION, now_iso),
            ]
            conn.executemany(
                """
                INSERT INTO consents (id, appointment_id, kind, granted, policy_version, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                consents_data,
            )

            # 4. Insert initial welcome assistant message
            conn.execute(
                """
                INSERT INTO messages (id, appointment_id, role, question_id, text, input_mode, created_at)
                VALUES (?, ?, 'assistant', NULL, ?, 'system', ?)
                """,
                (
                    welcome_msg_id,
                    appointment_id,
                    "Welcome to MediBrief AI. I will ask you a few short questions to prepare a summary for your doctor.",
                    now_iso,
                ),
            )

            # 5. Audit event
            conn.execute(
                """
                INSERT INTO audit_events (id, appointment_id, actor_role, action, created_at)
                VALUES (?, ?, 'patient', 'claim_appointment', ?)
                """,
                (str(uuid.uuid4()), appointment_id, now_iso),
            )
    finally:
        conn.close()

    state = get_intake_state(appointment_id, db_path=db_path)
    if not state:
        raise RuntimeError("Failed to retrieve intake state after claiming appointment.")
    return state


def get_intake_state(
    appointment_id: str, db_path: Optional[str] = None
) -> Optional[IntakeState]:
    conn = get_connection(db_path)
    try:
        appt = conn.execute(
            "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
        ).fetchone()
        if not appt:
            return None

        intake = conn.execute(
            "SELECT * FROM intakes WHERE appointment_id = ?", (appointment_id,)
        ).fetchone()
        if not intake:
            return None

        # Fetch messages
        msg_rows = conn.execute(
            "SELECT * FROM messages WHERE appointment_id = ? ORDER BY created_at ASC",
            (appointment_id,),
        ).fetchall()
        messages = [
            Message(
                id=m["id"],
                role=m["role"],
                text=m["text"],
                question_id=m["question_id"],
                input_mode=m["input_mode"],
                created_at=m["created_at"],
            )
            for m in msg_rows
        ]

        # Fetch fields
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

        # Fetch documents
        doc_rows = conn.execute(
            "SELECT * FROM documents WHERE appointment_id = ? ORDER BY created_at ASC",
            (appointment_id,),
        ).fetchall()
        documents = [
            DocumentMeta(
                id=d["id"],
                original_name=d["original_name"],
                mime_type=d["mime_type"],
                size_bytes=d["size_bytes"],
                extraction_status=d["extraction_status"],
            )
            for d in doc_rows
        ]

        # Determine current question
        current_question = None
        if intake["question_id"]:
            lang: Language = intake["language"]
            q_list = CLINICAL_QUESTIONS.get(lang, CLINICAL_QUESTIONS["en-IN"])
            current_question = next(
                (q for q in q_list if q.id == intake["question_id"]), None
            )

        urgent_state = UrgentState(
            flagged=bool(intake["urgent_flag"]),
            acknowledged=bool(intake["urgent_acknowledged"]),
            message=(
                "Urgent symptoms detected: If experiencing severe discomfort, chest pain, or trouble breathing, notify clinic staff immediately."
                if intake["urgent_flag"]
                else None
            ),
        )

        return IntakeState(
            appointment_id=appt["id"],
            token_hint=appt["token_hint"],
            status=appt["status"],
            language=intake["language"],
            revision=intake["revision"],
            question=current_question,
            messages=messages,
            fields=fields,
            urgent=urgent_state,
            documents=documents,
        )
    finally:
        conn.close()


def record_audit_event(
    actor_role: str,
    action: str,
    appointment_id: Optional[str] = None,
    target_id: Optional[str] = None,
    request_id: Optional[str] = None,
    db_path: Optional[str] = None,
) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO audit_events (id, appointment_id, actor_role, action, target_id, created_at, request_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    str(uuid.uuid4()),
                    appointment_id,
                    actor_role,
                    action,
                    target_id,
                    now_iso,
                    request_id,
                ),
            )
    finally:
        conn.close()
