"""MediBrief AI Authoritative FastAPI Application.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md and 06_ARCHITECTURE.md
"""

import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import MODE, VOICE_PROVIDER, AI_PROVIDER, SUPPORTED_LANGUAGES, DB_PATH
from app.db.schema import init_db, get_connection
from app.auth.security import OriginCSRFMiddleware
from app.api import staff, patient


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema and directories are initialized
    init_db()
    yield


app = FastAPI(
    title="MediBrief AI Backend",
    version="1.1.0",
    lifespan=lifespan,
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(OriginCSRFMiddleware)


# Normalized Error Handling strictly conforming to 08_API_CONTRACTS.md
@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    request_id = str(uuid.uuid4())
    if isinstance(exc.detail, dict) and "code" in exc.detail:
        code = exc.detail.get("code", "ERROR")
        message = exc.detail.get("message", "An error occurred.")
    else:
        status_to_code = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            409: "CONFLICT",
            413: "PAYLOAD_TOO_LARGE",
            415: "UNSUPPORTED_MEDIA_TYPE",
            422: "VALIDATION_ERROR",
            429: "RATE_LIMITED",
            500: "INTERNAL_SERVER_ERROR",
        }
        code = status_to_code.get(exc.status_code, "ERROR")
        message = str(exc.detail) if exc.detail else "An error occurred."

    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": code, "message": message, "request_id": request_id}},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    request_id = str(uuid.uuid4())
    error_msgs = []
    for err in exc.errors():
        loc = " -> ".join(str(l) for l in err.get("loc", []))
        msg = err.get("msg", "Invalid field")
        error_msgs.append(f"{loc}: {msg}")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "; ".join(error_msgs) if error_msgs else "Validation error",
                "request_id": request_id,
            }
        },
    )


# --- Public Endpoints ---

@app.get("/api/v1/health")
def health_check():
    # Verify DB readiness
    try:
        conn = get_connection()
        try:
            conn.execute("SELECT 1")
        finally:
            conn.close()
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "DATABASE_UNAVAILABLE", "message": f"Database not ready: {str(e)}"},
        )

    return {"status": "ok", "mode": MODE}


@app.get("/api/v1/config")
def get_config():
    return {
        "mode": MODE,
        "voice_provider": VOICE_PROVIDER,
        "ai_provider": AI_PROVIDER,
        "languages": SUPPORTED_LANGUAGES,
    }


# Include Routers
app.include_router(staff.router, prefix="/api/v1")
app.include_router(patient.router, prefix="/api/v1")
