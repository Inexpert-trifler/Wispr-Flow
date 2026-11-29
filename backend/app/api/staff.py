"""Staff API endpoints: login, logout, appointment token creation.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import FileResponse
from app.config import STAFF_COOKIE_NAME, STAFF_DEMO_CODE, MODE
from app.auth.guards import get_current_staff_session
from app.auth.security import check_rate_limit
from app.db.repository import (
    create_session,
    revoke_session_by_token,
    create_appointment,
    get_staff_queue,
    get_staff_appointment_detail,
)
from app.schemas import (
    StaffLoginRequest,
    StaffLoginResponse,
    StaffAppointmentResponse,
    QueueResponse,
    StaffAppointmentDetail,
    VerifyBriefRequest,
    VerifyBriefResponse,
    OkResponse,
)
from app.services.brief import verify_doctor_review
from app.services.documents import get_staff_document_file

router = APIRouter(prefix="/staff", tags=["staff"])


@router.post("/login", response_model=StaffLoginResponse)
async def staff_login(
    req: StaffLoginRequest,
    request: Request,
    response: Response,
):
    check_rate_limit(request)

    code = req.code.strip() if req.code else ""
    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "CODE_REQUIRED", "message": "Staff access code is required."},
        )

    # In demo mode, require matching STAFF_DEMO_CODE
    if code != STAFF_DEMO_CODE:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_STAFF_CODE", "message": "Invalid staff access code."},
        )

    raw_token, session_id = create_session(role="staff")

    response.set_cookie(
        key=STAFF_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        path="/",
    )

    return StaffLoginResponse(role="staff", mode=MODE)


@router.post("/logout", response_model=OkResponse)
async def staff_logout(
    request: Request,
    response: Response,
):
    token = request.cookies.get(STAFF_COOKIE_NAME)
    if token:
        revoke_session_by_token(token)

    response.delete_cookie(
        key=STAFF_COOKIE_NAME,
        path="/",
    )

    return OkResponse(ok=True)


@router.post(
    "/appointments",
    response_model=StaffAppointmentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def issue_appointment(
    session=Depends(get_current_staff_session),
):
    appointment_data = create_appointment()
    return StaffAppointmentResponse(**appointment_data)


@router.get("/appointments", response_model=QueueResponse)
async def list_staff_queue(
    session=Depends(get_current_staff_session),
):
    items = get_staff_queue()
    return QueueResponse(items=items)


@router.get("/appointments/{appointment_id}", response_model=StaffAppointmentDetail)
async def get_staff_appointment(
    appointment_id: str,
    session=Depends(get_current_staff_session),
):
    return get_staff_appointment_detail(appointment_id)


@router.post(
    "/appointments/{appointment_id}/verify",
    response_model=VerifyBriefResponse,
)
async def verify_appointment(
    appointment_id: str,
    req: VerifyBriefRequest,
    request: Request,
    session=Depends(get_current_staff_session),
):
    idempotency_key = request.headers.get("idempotency-key")
    return verify_doctor_review(
        appointment_id=appointment_id,
        req=req,
        staff_session_id=session["id"],
        idempotency_key=idempotency_key,
    )


@router.get("/appointments/{appointment_id}/documents/{document_id}")
async def download_staff_document(
    appointment_id: str,
    document_id: str,
    session=Depends(get_current_staff_session),
):
    file_path, filename, mime_type = get_staff_document_file(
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
