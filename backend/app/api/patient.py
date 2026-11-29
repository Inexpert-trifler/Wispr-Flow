"""Patient API endpoints: session claim, intake state retrieval, logout.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status, File, Form, UploadFile
from fastapi.responses import FileResponse
from app.config import PATIENT_COOKIE_NAME
from app.auth.guards import get_current_patient_session
from app.db.repository import (
    hash_token,
    get_appointment_by_token_hash,
    claim_appointment,
    create_session,
    revoke_session_by_token,
    get_intake_state,
)
from app.schemas import (
    ClaimSessionRequest,
    SubmitAnswerRequest,
    SkipQuestionRequest,
    UrgentAckRequest,
    CorrectionRequest,
    ConfirmBriefRequest,
    ShareBriefRequest,
    ShareBriefResponse,
    WithdrawResponse,
    Brief,
    IntakeState,
    OkResponse,
    DocumentUploadResponse,
    DocumentExtractionResponse,
)
from app.services.intake import (
    submit_patient_answer,
    skip_patient_question,
    acknowledge_urgent_warning,
)
from app.services.brief import (
    get_patient_brief,
    submit_patient_correction,
    confirm_patient_brief,
    share_patient_brief,
    withdraw_patient_brief,
)
from app.services.documents import (
    upload_patient_document,
    get_patient_document_file,
)
from app.services.ocr_adapter import run_document_extraction

router = APIRouter(prefix="/patient", tags=["patient"])


@router.post(
    "/session",
    response_model=IntakeState,
    status_code=status.HTTP_201_CREATED,
)
async def claim_patient_session(
    req: ClaimSessionRequest,
    response: Response,
):
    if not req.notice_accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "NOTICE_REQUIRED",
                "message": "Mandatory synthetic notice must be accepted before starting.",
            },
        )

    clean_token = req.token.strip()
    if not clean_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "TOKEN_REQUIRED", "message": "Appointment token is required."},
        )

    token_hash = hash_token(clean_token)
    appt = get_appointment_by_token_hash(token_hash)
    if not appt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "code": "INVALID_TOKEN",
                "message": "The entered appointment token was not found or is invalid.",
            },
        )

    # Check expiration
    now = datetime.now(timezone.utc)
    expires_at = datetime.fromisoformat(appt["expires_at"])
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if now > expires_at:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "EXPIRED_TOKEN",
                "message": "This appointment token has expired. Please ask hospital staff for a new token.",
            },
        )

    # Check single claim
    if appt["claimed_at"] is not None or appt["status"] != "ISSUED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "ALREADY_CLAIMED",
                "message": "This appointment token has already been claimed.",
            },
        )

    # Perform claim atomically
    intake_state = claim_appointment(
        appointment_id=appt["id"],
        language=req.language,
        voice_consent=req.voice_consent,
        staff_alert_consent=req.staff_alert_consent,
    )

    # Create patient session
    raw_token, _ = create_session(
        role="patient",
        appointment_id=appt["id"],
    )

    response.set_cookie(
        key=PATIENT_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        path="/",
    )

    return intake_state


@router.post("/logout", response_model=OkResponse)
async def patient_logout(
    request: Request,
    response: Response,
):
    token = request.cookies.get(PATIENT_COOKIE_NAME)
    if token:
        revoke_session_by_token(token)

    response.delete_cookie(
        key=PATIENT_COOKIE_NAME,
        path="/",
    )

    return OkResponse(ok=True)


@router.get("/intake", response_model=IntakeState)
async def get_patient_intake(
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    state = get_intake_state(appointment_id)
    if not state:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "INTAKE_NOT_FOUND", "message": "Active intake session not found."},
        )
    return state


@router.post("/messages", response_model=IntakeState)
async def submit_message(
    req: SubmitAnswerRequest,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return submit_patient_answer(appointment_id, req)


@router.post("/skip", response_model=IntakeState)
async def skip_question(
    req: SkipQuestionRequest,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return skip_patient_question(appointment_id, req)


@router.post("/urgent/ack", response_model=IntakeState)
async def acknowledge_urgent(
    req: UrgentAckRequest,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return acknowledge_urgent_warning(appointment_id, req)


@router.get("/brief", response_model=Brief)
async def get_brief(
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return get_patient_brief(appointment_id)


@router.post("/brief/corrections", response_model=Brief)
async def submit_correction(
    req: CorrectionRequest,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return submit_patient_correction(appointment_id, req)


@router.post("/brief/confirm", response_model=Brief)
async def confirm_brief(
    req: ConfirmBriefRequest,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return confirm_patient_brief(appointment_id, req.revision)


@router.post("/brief/share", response_model=ShareBriefResponse)
async def share_brief(
    req: ShareBriefRequest,
    request: Request,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    idempotency_key = request.headers.get("idempotency-key")
    return share_patient_brief(
        appointment_id=appointment_id,
        req=req,
        idempotency_key=idempotency_key,
        session_id=session["id"],
    )


@router.post("/brief/withdraw", response_model=WithdrawResponse)
async def withdraw_brief(
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return withdraw_patient_brief(appointment_id)


@router.post(
    "/documents",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    expected_revision: int = Form(...),
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    idempotency_key = request.headers.get("idempotency-key")
    file_bytes = await file.read()
    return upload_patient_document(
        appointment_id=appointment_id,
        file_content=file_bytes,
        original_filename=file.filename or "document",
        expected_revision=expected_revision,
        session_id=session["id"],
        idempotency_key=idempotency_key,
    )


@router.get("/documents/{document_id}")
async def download_patient_document(
    document_id: str,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    file_path, filename, mime_type = get_patient_document_file(
        appointment_id=appointment_id,
        document_id=document_id,
    )
    return FileResponse(
        path=str(file_path),
        media_type=mime_type,
        filename=filename,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post(
    "/documents/{document_id}/extract",
    response_model=DocumentExtractionResponse,
)
async def extract_document(
    document_id: str,
    session=Depends(get_current_patient_session),
):
    appointment_id = session["appointment_id"]
    return run_document_extraction(
        appointment_id=appointment_id,
        document_id=document_id,
    )
