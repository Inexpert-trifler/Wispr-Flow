"""Deterministic Seed Data Generator for MediBrief AI Demo.

Creates synthetic, non-PII appointments across all clinical and UI stages:
1. ISSUED: New token ready for patient claim (TK-DEMO-0001).
2. INTAKE: Active intake in progress with partial messages.
3. DRAFT: Questions completed, synthetic PDF attached, brief drafted.
4. CONFIRMED: Brief confirmed, ready for sharing with doctor.
5. SHARED: Consented and shared with doctor, visible in staff queue.
6. VERIFIED: Doctor verified with amendments and clinical rationale.
7. WITHDRAWN: Patient withdrew share consent (demonstrates access revocation).

Strictly compliant with project-kit/_ai_workspace/08_API_CONTRACTS.md and 07_DATA_MODELS.md.
"""

import json
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional

import app.config as config
from app.db.schema import init_db, get_connection
from app.db.repository import hash_token


SYNTHETIC_PDF = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
SYNTHETIC_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"


def seed_demo_data(
    db_path: Optional[str] = None,
    upload_dir_override: Optional[str] = None,
) -> dict[str, str]:
    """Seed synthetic appointments into the database."""
    target_db = db_path or config.DB_PATH
    init_db(target_db)

    effective_upload_dir = Path(upload_dir_override or config.UPLOAD_DIR).resolve()
    effective_upload_dir.mkdir(parents=True, exist_ok=True)

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    expires_future = (now + timedelta(hours=24)).isoformat()

    conn = get_connection(target_db)
    seeded_tokens = {}

    try:
        with conn:
            # 1. ISSUED Token (Unclaimed)
            t1 = "TK-DEMO-0001"
            a1_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0001', 'ISSUED', ?, ?, NULL)
                """,
                (a1_id, hash_token(t1), now_iso, expires_future),
            )
            seeded_tokens["ISSUED"] = t1

            # 2. INTAKE In Progress
            t2 = "TK-DEMO-0002"
            a2_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0002', 'INTAKE', ?, ?, ?)
                """,
                (a2_id, hash_token(t2), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, updated_at)
                VALUES (?, 'en-IN', 'q-severity', 2, ?)
                """,
                (a2_id, now_iso),
            )
            # Add 2 messages & fields
            m1_id = str(uuid.uuid4())
            conn.execute(
                """
                INSERT INTO messages (id, appointment_id, role, question_id, text, input_mode, created_at)
                VALUES (?, ?, 'patient', 'q-chief-complaint', 'Moderate sore throat and mild cough', 'voice', ?)
                """,
                (m1_id, a2_id, now_iso),
            )
            conn.execute(
                """
                INSERT INTO fields (id, appointment_id, field_key, value, status, source, evidence_type, evidence_id, evidence_excerpt, updated_revision, created_at)
                VALUES (?, ?, 'chief_complaint', 'Moderate sore throat and mild cough', 'known', 'patient_reported', 'message', ?, 'Moderate sore throat', 1, ?)
                """,
                (str(uuid.uuid4()), a2_id, m1_id, now_iso),
            )
            m2_id = str(uuid.uuid4())
            conn.execute(
                """
                INSERT INTO messages (id, appointment_id, role, question_id, text, input_mode, created_at)
                VALUES (?, ?, 'patient', 'q-onset-duration', 'Started 2 days ago gradually', 'text', ?)
                """,
                (m2_id, a2_id, now_iso),
            )
            conn.execute(
                """
                INSERT INTO fields (id, appointment_id, field_key, value, status, source, evidence_type, evidence_id, evidence_excerpt, updated_revision, created_at)
                VALUES (?, ?, 'onset_duration', 'Started 2 days ago gradually', 'known', 'patient_reported', 'message', ?, 'Started 2 days ago', 2, ?)
                """,
                (str(uuid.uuid4()), a2_id, m2_id, now_iso),
            )
            seeded_tokens["INTAKE"] = t2

            # 3. DRAFT with Attached Document
            t3 = "TK-DEMO-0003"
            a3_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0003', 'DRAFT', ?, ?, ?)
                """,
                (a3_id, hash_token(t3), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, updated_at)
                VALUES (?, 'en-IN', NULL, 7, ?)
                """,
                (a3_id, now_iso),
            )
            # Write a synthetic document file
            doc3_id = f"doc_{uuid.uuid4().hex[:12]}"
            doc3_file = f"{doc3_id}_prescription.pdf"
            with open(effective_upload_dir / doc3_file, "wb") as f:
                f.write(SYNTHETIC_PDF)

            conn.execute(
                """
                INSERT INTO documents (id, appointment_id, original_name, storage_key, mime_type, size_bytes, extraction_status, created_at)
                VALUES (?, ?, 'prescription.pdf', ?, 'application/pdf', ?, 'not_requested', ?)
                """,
                (doc3_id, a3_id, doc3_file, len(SYNTHETIC_PDF), now_iso),
            )
            seeded_tokens["DRAFT"] = t3

            # 4. CONFIRMED
            t4 = "TK-DEMO-0004"
            a4_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0004', 'CONFIRMED', ?, ?, ?)
                """,
                (a4_id, hash_token(t4), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, confirmed_revision, updated_at)
                VALUES (?, 'en-IN', NULL, 8, 8, ?)
                """,
                (a4_id, now_iso),
            )
            fields_sample = [
                {"key": "chief_complaint", "value": "Recurring migraine headache", "status": "known", "source": "patient_reported", "evidence": None},
                {"key": "onset_duration", "value": "5 days", "status": "known", "source": "patient_reported", "evidence": None},
            ]
            conn.execute(
                """
                INSERT INTO briefs (id, appointment_id, revision, fields_json, patient_summary, missing_fields_json, created_at)
                VALUES (?, ?, 8, ?, 'Patient reports recurring migraine headache lasting for 5 days.', '[]', ?)
                """,
                (str(uuid.uuid4()), a4_id, json.dumps(fields_sample), now_iso),
            )
            seeded_tokens["CONFIRMED"] = t4

            # 5. SHARED (Visible in Staff Queue)
            t5 = "TK-DEMO-0005"
            a5_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0005', 'SHARED', ?, ?, ?)
                """,
                (a5_id, hash_token(t5), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, confirmed_revision, updated_at)
                VALUES (?, 'en-IN', NULL, 9, 9, ?)
                """,
                (a5_id, now_iso),
            )
            conn.execute(
                """
                INSERT INTO briefs (id, appointment_id, revision, fields_json, patient_summary, missing_fields_json, created_at)
                VALUES (?, ?, 9, ?, 'Patient reports persistent joint pain in right knee.', '[]', ?)
                """,
                (str(uuid.uuid4()), a5_id, json.dumps([{"key": "chief_complaint", "value": "Persistent knee pain", "status": "known", "source": "patient_reported", "evidence": None}]), now_iso),
            )
            # Record consents
            conn.execute(
                """
                INSERT INTO consents (id, appointment_id, kind, granted, policy_version, brief_revision, created_at)
                VALUES (?, ?, 'share', 1, 'v1.0', 9, ?)
                """,
                (str(uuid.uuid4()), a5_id, now_iso),
            )
            # Attach a synthetic PNG
            doc5_id = f"doc_{uuid.uuid4().hex[:12]}"
            doc5_file = f"{doc5_id}_xray_sample.png"
            with open(effective_upload_dir / doc5_file, "wb") as f:
                f.write(SYNTHETIC_PNG)
            conn.execute(
                """
                INSERT INTO documents (id, appointment_id, original_name, storage_key, mime_type, size_bytes, extraction_status, created_at)
                VALUES (?, ?, 'xray_sample.png', ?, 'image/png', ?, 'not_requested', ?)
                """,
                (doc5_id, a5_id, doc5_file, len(SYNTHETIC_PNG), now_iso),
            )
            seeded_tokens["SHARED"] = t5

            # 6. VERIFIED
            t6 = "TK-DEMO-0006"
            a6_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0006', 'VERIFIED', ?, ?, ?)
                """,
                (a6_id, hash_token(t6), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, confirmed_revision, updated_at)
                VALUES (?, 'en-IN', NULL, 10, 10, ?)
                """,
                (a6_id, now_iso),
            )
            conn.execute(
                """
                INSERT INTO briefs (id, appointment_id, revision, fields_json, patient_summary, missing_fields_json, created_at)
                VALUES (?, ?, 10, ?, 'Patient reports acute abdominal discomfort.', '[]', ?)
                """,
                (str(uuid.uuid4()), a6_id, json.dumps([{"key": "chief_complaint", "value": "Acute abdominal discomfort", "status": "known", "source": "patient_reported", "evidence": None}]), now_iso),
            )
            # Review record
            amendments = [
                {"key": "severity", "value": "Moderate", "status": "known", "rationale": "Clinical assessment confirms moderate epigastric tenderness."}
            ]
            conn.execute(
                """
                INSERT INTO reviews (id, appointment_id, brief_revision, staff_session_id, review_revision, amendments_json, status, created_at)
                VALUES (?, ?, 10, 'staff_demo_session', 1, ?, 'verified', ?)
                """,
                (str(uuid.uuid4()), a6_id, json.dumps(amendments), now_iso),
            )
            seeded_tokens["VERIFIED"] = t6

            # 7. WITHDRAWN
            t7 = "TK-DEMO-0007"
            a7_id = f"appt_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT OR REPLACE INTO appointments (id, token_hash, token_hint, status, created_at, expires_at, claimed_at)
                VALUES (?, ?, 'TK-0007', 'WITHDRAWN', ?, ?, ?)
                """,
                (a7_id, hash_token(t7), now_iso, expires_future, now_iso),
            )
            conn.execute(
                """
                INSERT OR REPLACE INTO intakes (appointment_id, language, question_id, revision, confirmed_revision, updated_at)
                VALUES (?, 'en-IN', NULL, 5, 5, ?)
                """,
                (a7_id, now_iso),
            )
            seeded_tokens["WITHDRAWN"] = t7

    finally:
        conn.close()

    return seeded_tokens


if __name__ == "__main__":
    tokens = seed_demo_data()
    print("MediBrief AI Demo Seed Data created successfully:")
    for status_name, tok in tokens.items():
        print(f"  [{status_name}] Token: {tok}")
