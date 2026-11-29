"""Patient API endpoints: session claim, intake state retrieval, logout.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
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
    IntakeState,
    OkResponse,
)
from app.services.intake import (
    submit_patient_answer,
    skip_patient_question,
    acknowledge_urgent_warning,
)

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
