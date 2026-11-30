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
from fastapi import HTTPException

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
    QueueItem,
    StaffAppointmentDetail,
    Brief,
    ReviewDetail,
    ReviewAmendment,
)
from app.services.questions import get_first_question, CLINICAL_QUESTIONS, URGENT_NOTICES
from app.services.state_machine import validate_transition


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


def _insert_session(conn, role: str, appointment_id: Optional[str], ttl_hours: Optional[int]) -> Tuple[str, str]:
    """Store an opaque cookie credential in the caller's transaction."""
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

    conn.execute("""
        INSERT INTO sessions (id, appointment_id, role, credential_hash, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (session_id, appointment_id, role, credential_hash, expires_at, created_at))
    return raw_token, session_id


def create_session(role: str, appointment_id: Optional[str] = None, ttl_hours: Optional[int] = None,
                   db_path: Optional[str] = None) -> Tuple[str, str]:
    conn = get_connection(db_path)
    try:
        with conn:
            return _insert_session(conn, role, appointment_id, ttl_hours)
    finally:
        conn.close()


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
) -> tuple[IntakeState, str]:
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    first_q = get_first_question(language)

    welcome_msg_id = f"msg-{secrets.token_hex(4)}"

    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            # 1. Update appointment to INTAKE
            claimed = conn.execute(
                """
                UPDATE appointments
                SET status = 'INTAKE', claimed_at = ?
                WHERE id = ? AND status = 'ISSUED' AND claimed_at IS NULL AND expires_at > ?
                """,
                (now_iso, appointment_id, now_iso),
            )
            if not claimed.rowcount:
                raise HTTPException(409, detail={"code": "TOKEN_UNAVAILABLE", "message": "This token has already been claimed or has expired."})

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
            token, _ = _insert_session(conn, "patient", appointment_id, None)
            state = get_intake_state(appointment_id, existing_conn=conn)
            return state, token
    finally:
        conn.close()


def get_intake_state(
    appointment_id: str, db_path: Optional[str] = None, existing_conn: Optional[sqlite3.Connection] = None,
) -> Optional[IntakeState]:
    conn = existing_conn or get_connection(db_path)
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
            message=URGENT_NOTICES[intake["language"]] if intake["urgent_flag"] else None,
        )

        consents = dict(conn.execute("""
            SELECT kind, granted FROM consents WHERE appointment_id = ?
            AND kind IN ('voice_processing', 'staff_alert') ORDER BY created_at, rowid
        """, (appointment_id,)).fetchall())
        return IntakeState(
            appointment_id=appt["id"],
            token_hint=appt["token_hint"],
            status=appt["status"],
            language=intake["language"],
            revision=intake["revision"],
            voice_consent=bool(consents.get("voice_processing")),
            staff_alert_consent=bool(consents.get("staff_alert")),
            question=current_question,
            messages=messages,
            fields=fields,
            urgent=urgent_state,
            documents=documents,
        )
    finally:
        if existing_conn is None:
            conn.close()


def get_staff_queue(db_path: Optional[str] = None) -> list[QueueItem]:
    conn = get_connection(db_path)
    try:
        now_iso = datetime.now(timezone.utc).isoformat()
        with conn:
            conn.execute("UPDATE appointments SET status = 'EXPIRED' WHERE status = 'ISSUED' AND expires_at <= ?", (now_iso,))
        appts = conn.execute(
            "SELECT * FROM appointments ORDER BY created_at DESC"
        ).fetchall()

        items = []
        for appt in appts:
            appt_id = appt["id"]
            intake = conn.execute(
                "SELECT * FROM intakes WHERE appointment_id = ?", (appt_id,)
            ).fetchone()

            urgent_alert = False
            updated_at = appt["created_at"]

            if intake:
                updated_at = intake["updated_at"]
                if intake["urgent_flag"] and appt["status"] != "WITHDRAWN":
                    # Check if alert consent was explicitly granted or status is shared/verified
                    if appt["status"] in ("SHARED", "VERIFIED"):
                        urgent_alert = True
                    else:
                        consent_row = conn.execute(
                            """
                            SELECT granted FROM consents
                            WHERE appointment_id = ? AND kind = 'staff_alert'
                            ORDER BY created_at DESC LIMIT 1
                            """,
                            (appt_id,),
                        ).fetchone()
                        if consent_row and consent_row["granted"]:
                            urgent_alert = True

            items.append(
                QueueItem(
                    appointment_id=appt_id,
                    token_hint=appt["token_hint"],
                    status=appt["status"],
                    urgent_alert=urgent_alert,
                    updated_at=updated_at,
                )
            )

        # Log audit event
        record_audit_event(
            actor_role="staff",
            action="list_queue",
            db_path=db_path,
            existing_conn=conn,
        )

        conn.commit()
        return items
    finally:
        conn.close()


def get_staff_appointment_detail(
    appointment_id: str, db_path: Optional[str] = None
) -> StaffAppointmentDetail:
    conn = get_connection(db_path)
    try:
        appt = conn.execute(
            "SELECT * FROM appointments WHERE id = ?", (appointment_id,)
        ).fetchone()

        if not appt:
            raise HTTPException(
                status_code=404,
                detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
            )

        # Enforce pre-share privacy and withdrawal rules
        status = appt["status"]
        if status == "WITHDRAWN":
            record_audit_event(
                actor_role="staff",
                action="denied_access_withdrawn",
                appointment_id=appointment_id,
                db_path=db_path,
                existing_conn=conn,
            )
            conn.commit()
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "FORBIDDEN_WITHDRAWN",
                    "message": "Patient has withdrawn consent for this brief.",
                },
            )

        if status not in ("SHARED", "VERIFIED"):
            record_audit_event(
                actor_role="staff",
                action="denied_access_pre_share",
                appointment_id=appointment_id,
                db_path=db_path,
                existing_conn=conn,
            )
            conn.commit()
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "PRE_SHARE_FORBIDDEN",
                    "message": "Appointment details and patient brief are not accessible prior to patient consent and sharing.",
                },
            )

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

        # Fetch latest brief if available
        brief_row = conn.execute(
            "SELECT * FROM briefs WHERE appointment_id = ? ORDER BY revision DESC LIMIT 1",
            (appointment_id,),
        ).fetchone()
        brief = None
        if brief_row:
            fields_data = json.loads(brief_row["fields_json"])
            fields = [Field(**f) for f in fields_data]
            missing_fields = json.loads(brief_row["missing_fields_json"])
            intake_row = conn.execute(
                "SELECT confirmed_revision, shared_revision FROM intakes WHERE appointment_id = ?",
                (appointment_id,),
            ).fetchone()
            brief = Brief(
                appointment_id=appointment_id,
                revision=brief_row["revision"],
                fields=fields,
                patient_summary=brief_row["patient_summary"],
                missing_fields=missing_fields,
                confirmed_revision=intake_row["confirmed_revision"] if intake_row else None,
                shared_revision=intake_row["shared_revision"] if intake_row else None,
            )

        # Fetch review if available
        review_row = conn.execute(
            "SELECT * FROM reviews WHERE appointment_id = ? ORDER BY review_revision DESC LIMIT 1",
            (appointment_id,),
        ).fetchone()
        review = None
        if review_row:
            amendments_data = json.loads(review_row["amendments_json"])
            amendments = [ReviewAmendment(**a) for a in amendments_data]
            review = ReviewDetail(
                review_revision=review_row["review_revision"],
                amendments=amendments,
                verified_at=review_row["created_at"],
            )

        # Log audit event
        record_audit_event(
            actor_role="staff",
            action="view_appointment",
            appointment_id=appointment_id,
            db_path=db_path,
            existing_conn=conn,
        )

        conn.commit()
        return StaffAppointmentDetail(
            appointment_id=appt["id"],
            token_hint=appt["token_hint"],
            status=appt["status"],
            brief=brief,
            messages=messages,
            documents=documents,
            review=review,
        )
    finally:
        conn.close()


def update_appointment_status(
    appointment_id: str,
    target_status: AppointmentStatus,
    db_path: Optional[str] = None,
) -> None:
    conn = get_connection(db_path)
    try:
        with conn:
            appt = conn.execute(
                "SELECT status FROM appointments WHERE id = ?", (appointment_id,)
            ).fetchone()
            if not appt:
                raise HTTPException(
                    status_code=404,
                    detail={"code": "APPOINTMENT_NOT_FOUND", "message": "Appointment not found."},
                )

            current_status = appt["status"]
            validate_transition(current_status, target_status)

            conn.execute(
                "UPDATE appointments SET status = ? WHERE id = ?",
                (target_status, appointment_id),
            )
            record_audit_event(
                actor_role="system",
                action=f"transition_status_to_{target_status.lower()}",
                appointment_id=appointment_id,
                db_path=db_path,
                existing_conn=conn,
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
    existing_conn: Optional[sqlite3.Connection] = None,
) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    if existing_conn:
        existing_conn.execute(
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
        return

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
