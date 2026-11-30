"""Store mutation receipts in the same SQLite transaction as their changes."""

import hashlib
import sqlite3
from datetime import datetime, timezone
from typing import TypeVar

from fastapi import HTTPException
from pydantic import BaseModel

Result = TypeVar("Result", bound=BaseModel)


def request_hash(request: BaseModel) -> str:
    return hashlib.sha256(request.model_dump_json().encode()).hexdigest()


def read_receipt(conn: sqlite3.Connection, owner: str, route: str, key: str,
                 fingerprint: str, result_type: type[Result]) -> Result | None:
    row = conn.execute(
        "SELECT request_hash, response_json FROM idempotency_records WHERE session_id = ? AND route = ? AND key = ?",
        (owner, route, key),
    ).fetchone()
    if not row:
        return None
    if row["request_hash"] != fingerprint:
        raise HTTPException(409, detail={
            "code": "IDEMPOTENCY_CONFLICT",
            "message": "This request ID was already used with different details.",
        })
    return result_type.model_validate_json(row["response_json"])


def save_receipt(conn: sqlite3.Connection, owner: str, route: str, key: str,
                 fingerprint: str, result: BaseModel, status_code: int = 200) -> None:
    conn.execute("""
        INSERT INTO idempotency_records (session_id, route, key, request_hash, response_status, response_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (owner, route, key, fingerprint, status_code, result.model_dump_json(), datetime.now(timezone.utc).isoformat()))
