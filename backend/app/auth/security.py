"""Security middleware and guards: Origin/CSRF validation and Rate Limiting.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

import time
from collections import defaultdict
from typing import Optional
from urllib.parse import urlsplit
from app import config
from fastapi import Request, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse
import uuid


class RateLimiter:
    """In-memory sliding window rate limiter."""

    def __init__(self, limit: int = 10, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self.requests: dict[str, list[float]] = defaultdict(list)

    def is_rate_limited(self, key: str) -> bool:
        now = time.time()
        cutoff = now - self.window_seconds
        # Clean older requests
        timestamps = [t for t in self.requests[key] if t > cutoff]
        self.requests[key] = timestamps
        if len(timestamps) >= self.limit:
            return True
        self.requests[key].append(now)
        return False

    def reset(self):
        self.requests.clear()


login_rate_limiter = RateLimiter(limit=10, window_seconds=60)


def check_rate_limit(request: Request, limiter: Optional[RateLimiter] = None) -> None:
    target_limiter = limiter or login_rate_limiter
    client_ip = request.client.host if request.client else "unknown"
    key = f"{client_ip}:{request.url.path}"
    if target_limiter.is_rate_limited(key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "RATE_LIMITED",
                "message": "Too many requests. Please try again later.",
            },
        )


class OriginCSRFMiddleware(BaseHTTPMiddleware):
    """Enforces matching Origin/Referer for state-modifying requests."""

    SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

    async def dispatch(self, request: Request, call_next):
        if request.method in self.SAFE_METHODS:
            return await call_next(request)

        source = request.headers.get("origin") or request.headers.get("referer")
        allowed = {str(request.base_url).rstrip("/")}
        if config.PUBLIC_ORIGIN:
            allowed.add(config.PUBLIC_ORIGIN.rstrip("/"))
        # Browser writes carry Origin or Referer. Same-origin CLI/API requests can omit both.
        if source:
            try:
                parsed = urlsplit(source)
                origin = f"{parsed.scheme}://{parsed.netloc}"
            except ValueError:
                origin = ""
            if origin not in allowed:
                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    content={"error": {
                        "code": "CSRF_FORBIDDEN",
                        "message": "Please open MediBrief from its configured clinic address.",
                        "request_id": str(uuid.uuid4()),
                    }},
                )
        return await call_next(request)
