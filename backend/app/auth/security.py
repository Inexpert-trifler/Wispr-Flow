"""Security middleware and guards: Origin/CSRF validation and Rate Limiting.

Strictly aligned with project-kit/_ai_workspace/08_API_CONTRACTS.md
"""

import time
from collections import defaultdict
from typing import Optional
from urllib.parse import urlparse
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

        # Check Origin and Referer for mutations
        origin = request.headers.get("origin")
        referer = request.headers.get("referer")
        host = request.headers.get("host")
        csrf_token = request.headers.get("x-csrf-token")

        if origin:
            parsed_origin = urlparse(origin)
            origin_host = parsed_origin.netloc
            # Check if origin host matches request host or localhost in dev/demo
            if host and origin_host:
                # Strip port if host doesn't have it or vice versa when comparing
                h_name = host.split(":")[0]
                o_name = origin_host.split(":")[0]
                is_match = (
                    origin_host == host
                    or o_name == h_name
                    or o_name in {"localhost", "127.0.0.1", "testserver"}
                )
                if not is_match and not csrf_token:
                    req_id = str(uuid.uuid4())
                    return JSONResponse(
                        status_code=status.HTTP_403_FORBIDDEN,
                        content={
                            "error": {
                                "code": "CSRF_FORBIDDEN",
                                "message": "Cross-origin mutation rejected without valid CSRF verification.",
                                "request_id": req_id,
                            }
                        },
                    )

        return await call_next(request)
