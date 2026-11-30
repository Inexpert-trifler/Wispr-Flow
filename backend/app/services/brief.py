"""Service for Patient Brief Generation, Corrections, Confirmation, Consented Sharing, Withdrawal & Doctor Verification.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md.
"""

import sqlite3
import json
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import HTTPException, status

import app.config as config
from app.db.schema import get_connection
from app.db.replay import request_hash, read_receipt, save_receipt
from app.services.intake import check_urgent_symptoms, require_voice_consent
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

FIELD_LABELS = {
    "en-IN": ["Main concern", "When it started", "Severity", "Health history", "Medicines", "Allergies", "Treatments tried", "Other concerns"],
    "hi-IN": ["मुख्य परेशानी", "शुरुआत और अवधि", "तीव्रता", "स्वास्थ्य का इतिहास", "दवाइयाँ", "एलर्जी", "पहले आज़माए गए उपचार", "अन्य चिंताएँ"],
    "gu-IN": ["મુખ્ય તકલીફ", "શરૂઆત અને સમયગાળો", "ગંભીરતા", "આરોગ્ય ઇતિહાસ", "દવાઓ", "એલર્જી", "અગાઉના ઉપચારો", "અન્ય ચિંતાઓ"],
    "bn-IN": ["প্রধান সমস্যা", "সূচনা এবং সময়কাল", "তীব্রতা", "চিকিৎসার ইতিহাস", "ওষুধ", "অ্যালার্জি", "পূর্ববর্তী চিকিৎসা", "অন্যান্য দুশ্চিন্তা"],
    "te-IN": ["ముఖ్య సమస్య", "ప్రారంభం మరియు వ్యవధి", "తీవ్రత", "ఆరోగ్య చరిత్ర", "మందులు", "అలర్జీలు", "మునుపటి చికిత్సలు", "ఇతర సమస్యలు"],
    "mr-IN": ["मुख्य त्रास", "सुरुवात आणि कालावधी", "तीव्रता", "वैद्यकीय इतिहास", "औषधे", "ॲलर्जी", "मागील उपचार", "इतर चिंता"],
    "ta-IN": ["முக்கிய பிரச்சனை", "தொடக்கம் மற்றும் காலம்", "தீவிரம்", "மருத்துவ வரலாறு", "மருந்துகள்", "அலர்ஜி", "முந்தைய சிகிச்சைகள்", "இதர கவலைகள்"],
    "ur-IN": ["بنیادی مسئلہ", "شروعات اور مدت", "شدت", "طبی ہسٹری", "ادویات", "الرجی", "سابقہ علاج", "دیگر خدشات"],
    "kn-IN": ["ಮುಖ್ಯ ತೊಂದರೆ", "ಆರಂಭ ಮತ್ತು ಅವಧಿ", "ತೀವ್ರತೆ", "ಆರೋಗ್ಯ ಇತಿಹಾಸ", "ಔಷಧಿಗಳು", "ಅಲರ್ಜಿಗಳು", "ಪ್ರಯತ್ನಿಸಿದ ಚಿಕಿತ್ಸೆಗಳು", "ಇತರ ಕಳವಳಗಳು"],
    "ml-IN": ["പ്രധാന പ്രശ്നം", "ആരംഭവും കാലാവധിയും", "കാഠിന്യം", "ആരോഗ്യ ചരിത്രം", "മരുന്നുകൾ", "അലർജികൾ", "മുൻ ചികിത്സകൾ", "മറ്റ് ആശങ്കകൾ"],
    "pa-IN": ["ਮੁੱਖ ਸਮੱਸਿਆ", "ਸ਼ੁਰੂਆਤ ਅਤੇ ਸਮਾਂ", "ਗੰਭੀਰਤਾ", "ਸਿਹਤ ਇਤਿਹਾਸ", "ਦਵਾਈਆਂ", "ਐਲਰਜੀ", "ਪਹਿਲਾਂ ਕੀਤੇ ਇਲਾਜ", "ਹੋਰ ਚਿੰਤਾਵਾਂ"],
    "or-IN": ["ମୁଖ୍ୟ ସମସ୍ୟା", "ଆରମ୍ଭ এবং ସମୟ", "ଗମ୍ଭୀରତା", "ସ୍ୱାସ୍ଥ୍ୟ ଇତିହାସ", "ଔଷଧ", "ଆଲର୍ଜି", "ପୂର୍ବ ଚିକିତ୍ସା", "ଅନ୍ୟାନ୍ୟ ଚିନ୍ତା"],
    "mixed": ["Main problem", "Kab se", "Severity", "Health history", "Dawaiyan", "Allergies", "Pehle ke treatments", "Aur concerns"],
}

ALL_CLINICAL_FIELD_KEYS = (
    "chief_complaint", "onset_duration", "severity", "medical_history",
    "medications", "allergies", "prior_treatments", "concerns",
)

UNCERTAIN_LABELS = {
    "en-IN": "uncertain", "hi-IN": "अनिश्चित", "gu-IN": "અનિશ્ચિત",
    "bn-IN": "অনিশ্চিত", "te-IN": "అనిశ్చితం", "mr-IN": "अनिश्‍चित",
    "ta-IN": "நிச்சயமற்றது", "ur-IN": "غیر یقینی", "kn-IN": "ಖಚಿತವಿಲ್ಲ",
    "ml-IN": "തീർച്ചയില്ല", "pa-IN": "ਅਨਿਸ਼ਚਿਤ", "or-IN": "ଅନିଶ୍ଚିତ",
    "mixed": "confirm karna hai"
}


def format_patient_summary(fields: list[Field], language: str = "en-IN") -> str:
    labels = FIELD_LABELS.get(language, FIELD_LABELS["en-IN"])
    uncertain = UNCERTAIN_LABELS.get(language, UNCERTAIN_LABELS["en-IN"])
    values = {field.key: field for field in fields if field.value and field.status != "unknown"}
    summary = []
    for key, label in zip(ALL_CLINICAL_FIELD_KEYS, labels):
        field = values.get(key)
        if field:
            qualifier = f" ({uncertain})" if field.status == "uncertain" else ""
            summary.append(f"{label}{qualifier}: {field.value}")
    return ". ".join(summary)


def validate_field_value(key: str, value: Optional[str], field_status: str) -> None:
    if key not in ALL_CLINICAL_FIELD_KEYS:
        raise HTTPException(400, detail={"code": "INVALID_FIELD", "message": "Choose a field from the visit brief."})
    if field_status != "unknown" and (not value or not value.strip()):
        raise HTTPException(400, detail={"code": "VALUE_REQUIRED", "message": "Enter a value or mark this field unknown."})
    if value and len(value) > 2000:
        raise HTTPException(400, detail={"code": "VALUE_TOO_LONG", "message": "A field may contain up to 2000 characters."})


def get_patient_brief(
    appointment_id: str,
    db_path: Optional[str] = None,
    existing_conn: Optional[sqlite3.Connection] = None,
) -> Brief:
    conn = existing_conn or get_connection(db_path)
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

        if intake["question_id"] is not None:
            raise HTTPException(409, detail={"code": "INTAKE_INCOMPLETE", "message": "Finish the intake questions before reviewing your brief."})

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

        patient_summary = format_patient_summary(fields, intake["language"])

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
        if existing_conn is None:
            conn.close()


def submit_patient_correction(
    appointment_id: str,
    req: CorrectionRequest,
    db_path: Optional[str] = None,
) -> Brief:
    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            route = "/patient/brief/corrections"
            fingerprint = request_hash(req)
            replay = read_receipt(conn, appointment_id, route, req.client_request_id, fingerprint, Brief)
            if replay is not None:
                return replay
            validate_field_value(req.field_key, req.value, req.status)
            require_voice_consent(conn, appointment_id, req.input_mode)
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

            if appt["status"] not in ("DRAFT", "CONFIRMED"):
                raise HTTPException(409, detail={"code": "INTAKE_INCOMPLETE", "message": "Finish intake before editing the brief."})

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

            if field_val and check_urgent_symptoms(field_val):
                conn.execute("UPDATE intakes SET urgent_flag = 1, urgent_acknowledged = 0 WHERE appointment_id = ?", (appointment_id,))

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
            brief = get_patient_brief(appointment_id, existing_conn=conn)
            save_receipt(conn, appointment_id, route, req.client_request_id, fingerprint, brief)
            return brief
    finally:
        conn.close()


def confirm_patient_brief(
    appointment_id: str,
    revision: int,
    db_path: Optional[str] = None,
) -> Brief:
    conn = get_connection(db_path)
    try:
        with conn:
            conn.execute("BEGIN IMMEDIATE")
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
            brief = get_patient_brief(appointment_id, existing_conn=conn)
            if appt["status"] == "CONFIRMED" and intake["confirmed_revision"] == revision:
                return brief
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
            conn.execute("BEGIN IMMEDIATE")
            # Check Idempotency Record
            if idempotency_key and session_id:
                cached = conn.execute(
                    "SELECT response_json, request_hash FROM idempotency_records WHERE session_id = ? AND route = '/patient/brief/share' AND key = ?",
                    (session_id, idempotency_key),
                ).fetchone()
                if cached:
                    if cached["request_hash"] != str(req.revision):
                        raise HTTPException(409, detail={"code": "IDEMPOTENCY_CONFLICT", "message": "This request ID belongs to a different revision."})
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
            conn.execute("BEGIN IMMEDIATE")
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

            if appt["status"] != "SHARED":
                raise HTTPException(409, detail={"code": "NOT_SHARED", "message": "Only a shared brief can be withdrawn."})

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
            conn.execute("BEGIN IMMEDIATE")
            route = f"/staff/appointments/{appointment_id}/verify"
            fingerprint = request_hash(req)
            if idempotency_key:
                replay = read_receipt(conn, staff_session_id, route, idempotency_key, fingerprint, VerifyBriefResponse)
                if replay is not None:
                    return replay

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

            if req.expected_review_revision != 0:
                raise HTTPException(409, detail={"code": "STALE_REVISION", "message": "Refresh the current clinician review."})

            # Amendment rationale check: rationale is mandatory on every amendment
            amended_keys = set()
            for amendment in req.amendments:
                validate_field_value(amendment.key, amendment.value, amendment.status)
                if amendment.key in amended_keys:
                    raise HTTPException(400, detail={"code": "DUPLICATE_FIELD", "message": "Each field may have one amendment."})
                amended_keys.add(amendment.key)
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
                save_receipt(conn, staff_session_id, route, idempotency_key, fingerprint, res)

            record_audit_event(
                actor_role="staff",
                action="verify_appointment",
                appointment_id=appointment_id,
                existing_conn=conn,
            )

            return res
    finally:
        conn.close()
