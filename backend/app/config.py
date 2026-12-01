"""MediBrief AI Application Configuration.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 05_TECH_REQUIREMENTS.md
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

MODE: str = os.getenv("MEDIBRIEF_MODE", "demo")
PUBLIC_ORIGIN: str = os.getenv("PUBLIC_ORIGIN", "")
VOICE_PROVIDER: str = os.getenv("MEDIBRIEF_VOICE_PROVIDER", "local-whisper")
AI_PROVIDER: str = os.getenv("MEDIBRIEF_AI_PROVIDER", "rules")
SUPPORTED_LANGUAGES: list[str] = [
    "en-IN", "hi-IN", "gu-IN", "bn-IN", "te-IN", "mr-IN", "ta-IN", "ur-IN",
    "kn-IN", "or-IN", "ml-IN", "pa-IN", "as-IN", "mai-IN", "sat-IN", "ks-IN",
    "ne-IN", "kok-IN", "sd-IN", "doi-IN", "mni-IN", "brx-IN", "sa-IN", "mixed"
]

DB_PATH: str = os.getenv("MEDIBRIEF_DB_PATH", str(BASE_DIR / "medibrief.db"))
UPLOAD_DIR: str = os.getenv("MEDIBRIEF_UPLOAD_DIR", str(BASE_DIR / "uploads"))

SECURE_COOKIES = os.getenv("MEDIBRIEF_SECURE_COOKIES") == "true"
STAFF_DEMO_CODE: str = os.getenv("STAFF_DEMO_CODE", "demo-staff-123")
if SECURE_COOKIES and (len(STAFF_DEMO_CODE) < 12 or STAFF_DEMO_CODE == "demo-staff-123"):
    raise RuntimeError("Configure a unique STAFF_DEMO_CODE of at least 12 characters for hosted operation.")

PATIENT_COOKIE_NAME: str = "medibrief_patient_session"
STAFF_COOKIE_NAME: str = "medibrief_staff_session"

APPOINTMENT_TOKEN_TTL_MINUTES: int = int(os.getenv("APPOINTMENT_TOKEN_TTL_MINUTES", "30"))
PATIENT_SESSION_TTL_HOURS: int = int(os.getenv("PATIENT_SESSION_TTL_HOURS", "2"))
STAFF_SESSION_TTL_HOURS: int = int(os.getenv("STAFF_SESSION_TTL_HOURS", "8"))

POLICY_VERSION: str = "v1.0"
