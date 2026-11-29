"""State transition engine for MediBrief AI appointments.

Strictly aligned with project-kit/_ai_workspace/07_DATA_MODELS.md and 08_API_CONTRACTS.md.
"""

from typing import Set, Dict
from fastapi import HTTPException, status
from app.schemas import AppointmentStatus

ALLOWED_TRANSITIONS: Dict[AppointmentStatus, Set[AppointmentStatus]] = {
    "ISSUED": {"INTAKE", "EXPIRED"},
    "INTAKE": {"DRAFT", "EXPIRED", "WITHDRAWN"},
    "DRAFT": {"CONFIRMED", "INTAKE", "WITHDRAWN"},
    "CONFIRMED": {"SHARED", "DRAFT", "WITHDRAWN"},
    "SHARED": {"VERIFIED", "WITHDRAWN"},
    "VERIFIED": set(),  # Terminal state
    "WITHDRAWN": set(),  # Terminal state
    "EXPIRED": set(),  # Terminal state
}


def can_transition(current: AppointmentStatus, target: AppointmentStatus) -> bool:
    allowed = ALLOWED_TRANSITIONS.get(current, set())
    return target in allowed


def validate_transition(current: AppointmentStatus, target: AppointmentStatus) -> None:
    if current == target:
        return
    if not can_transition(current, target):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "INVALID_STATE_TRANSITION",
                "message": f"Illegal state transition from {current} to {target}.",
            },
        )
