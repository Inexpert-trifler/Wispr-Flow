"""Authentication guards and cookie session extraction for staff and patient roles.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

from typing import Optional
import sqlite3
from fastapi import Request, HTTPException, status
from app.config import STAFF_COOKIE_NAME, PATIENT_COOKIE_NAME
from app.db.repository import get_session_by_token


class AuthException(HTTPException):
    def __init__(self, status_code: int, code: str, message: str):
        super().__init__(
            status_code=status_code,
            detail={"code": code, "message": message},
        )


async def get_current_staff_session(request: Request) -> sqlite3.Row:
    token = request.cookies.get(STAFF_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED_STAFF", "message": "Staff authentication required."},
        )

    session = get_session_by_token(token)
    if not session or session["role"] != "staff":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED_STAFF", "message": "Invalid or expired staff session."},
        )

    return session


async def get_current_patient_session(request: Request) -> sqlite3.Row:
    token = request.cookies.get(PATIENT_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED_PATIENT", "message": "Patient authentication required."},
        )

    session = get_session_by_token(token)
    if not session or session["role"] != "patient" or not session["appointment_id"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "UNAUTHORIZED_PATIENT", "message": "Invalid or expired patient session."},
        )

    return session
