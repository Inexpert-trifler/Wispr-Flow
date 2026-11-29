"""SQLite Database Schema and Initialization for MediBrief AI.

Strictly aligned with project-kit/_ai_workspace/07_DATA_MODELS.md
"""

import os
import sqlite3
from pathlib import Path
from typing import Optional
import app.config as config

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    token_hash TEXT UNIQUE NOT NULL,
    token_hint TEXT NOT NULL,
    status TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    claimed_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    appointment_id TEXT,
    role TEXT NOT NULL,
    credential_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS intakes (
    appointment_id TEXT PRIMARY KEY,
    language TEXT NOT NULL,
    question_id TEXT,
    revision INTEGER NOT NULL DEFAULT 0,
    confirmed_revision INTEGER,
    shared_revision INTEGER,
    urgent_flag BOOLEAN NOT NULL DEFAULT 0,
    urgent_acknowledged BOOLEAN NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS consents (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    granted BOOLEAN NOT NULL,
    policy_version TEXT NOT NULL,
    brief_revision INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    role TEXT NOT NULL,
    question_id TEXT,
    text TEXT NOT NULL,
    input_mode TEXT NOT NULL,
    client_request_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fields (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    field_key TEXT NOT NULL,
    value TEXT,
    status TEXT NOT NULL,
    source TEXT NOT NULL,
    evidence_type TEXT,
    evidence_id TEXT,
    evidence_excerpt TEXT,
    evidence_page INTEGER,
    updated_revision INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    original_name TEXT NOT NULL,
    storage_key TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    extraction_status TEXT NOT NULL DEFAULT 'not_requested',
    extracted_text TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS briefs (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    fields_json TEXT NOT NULL,
    patient_summary TEXT NOT NULL,
    missing_fields_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
    UNIQUE(appointment_id, revision)
);

CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    appointment_id TEXT NOT NULL,
    brief_revision INTEGER NOT NULL,
    staff_session_id TEXT NOT NULL,
    review_revision INTEGER NOT NULL DEFAULT 1,
    amendments_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'verified',
    created_at TEXT NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    appointment_id TEXT,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_id TEXT,
    created_at TEXT NOT NULL,
    request_id TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_records (
    session_id TEXT NOT NULL,
    route TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    response_status INTEGER NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (session_id, route, key)
);
"""


def get_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    target_path = db_path or config.DB_PATH
    Path(target_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(target_path, timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def init_db(db_path: Optional[str] = None) -> None:
    target_path = db_path or config.DB_PATH
    Path(target_path).parent.mkdir(parents=True, exist_ok=True)
    Path(config.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    conn = get_connection(target_path)
    try:
        with conn:
            conn.executescript(SCHEMA_SQL)
    finally:
        conn.close()
