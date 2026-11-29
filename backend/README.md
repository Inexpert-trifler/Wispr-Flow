# MediBrief AI - Authoritative Backend & API Guide

MediBrief AI backend service implementing secure, deterministic patient intake, document handling, consented sharing, and physician verification.

Strictly aligned with project architecture:
- [08_API_CONTRACTS.md](../project-kit/_ai_workspace/08_API_CONTRACTS.md)
- [07_DATA_MODELS.md](../project-kit/_ai_workspace/07_DATA_MODELS.md)
- [06_ARCHITECTURE.md](../project-kit/_ai_workspace/06_ARCHITECTURE.md)
- [09_AI_CODING_RULES.md](../project-kit/_ai_workspace/09_AI_CODING_RULES.md)

---

## 1. Principles & Safety Guarantees

- **Synthetic Data Only**: Operates in zero-cloud-cost demo mode. No real patient PII, diagnosis, or prescription generation.
- **Pre-Share Privacy Barrier**: Doctor queue shows only opaque token hint (`TK-XXXX`), appointment status, and urgent alert flag prior to explicit patient consent and sharing. Clinical records, messages, and document downloads return `403 PRE_SHARE_FORBIDDEN` before share.
- **Post-Withdrawal Revocation**: When a patient withdraws consent before verification, doctor access is instantly severed with `403 FORBIDDEN_WITHDRAWN`.
- **Source Immutability**: Patient brief and reported message evidence are strictly immutable. Doctor verification amendments and rationales are stored in a distinct `reviews` record.
- **Session Separation**: Strict dual-cookie separation:
  - `medibrief_patient_session`: Patient intake and brief operations.
  - `medibrief_staff_session`: Hospital staff token issue, queue, and verification.
  - Staff cookie cannot invoke patient endpoints; patient cookie cannot invoke staff endpoints.
- **CSRF & Concurrency Protection**:
  - `OriginCSRFMiddleware`: Blocks cross-origin mutation requests.
  - Optimistic concurrency: Mutations require `expected_revision` and return `409 STALE_REVISION` on mismatch.
  - Idempotency: Header `Idempotency-Key` prevents duplicate write actions on message submission, document uploads, brief sharing, and doctor verification.

---

## 2. Quickstart & Local Setup

### Prerequisites
- Python 3.11+ (Python 3.13 recommended)
- Virtual environment (`venv`)

### Installation & Run
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run the backend development server
uvicorn app.main:app --reload --port 8000
```

The API will be available at `http://localhost:8000/api/v1`.

---

## 3. Demo Data Seeder Strategy

To quickly populate the local database with appointments across all clinical and UI stages, run the deterministic seed script:

```bash
cd backend
PYTHONPATH=. .venv/bin/python app/db/seed.py
```

### Seeded Demo Tokens

| Clinical State | Token | Token Hint | Description / UI Testing Focus |
|---|---|---|---|
| **ISSUED** | `TK-DEMO-0001` | `TK-0001` | Unclaimed appointment token ready for patient claim with synthetic notice. |
| **INTAKE** | `TK-DEMO-0002` | `TK-0002` | In-progress intake with 2 answers recorded; current question is `q-severity`. |
| **DRAFT** | `TK-DEMO-0003` | `TK-0003` | Intake completed, synthetic PDF prescription attached, ready for brief review. |
| **CONFIRMED** | `TK-DEMO-0004` | `TK-0004` | Brief confirmed by patient, ready for consented sharing with physician. |
| **SHARED** | `TK-DEMO-0005` | `TK-0005` | Shared with explicit consent; appears in staff queue with downloadable PNG image. |
| **VERIFIED** | `TK-DEMO-0006` | `TK-0006` | Physician reviewed and verified with clinical amendment and rationale. |
| **WITHDRAWN** | `TK-DEMO-0007` | `TK-0007` | Consent withdrawn; doctor detail view returns `403 FORBIDDEN_WITHDRAWN`. |

---

## 4. API Reference Summary

All endpoints are prefixed with `/api/v1`.

### Public & System
- `GET /api/v1/health`: Readiness check confirming database connectivity.
- `GET /api/v1/config`: Runtime configuration (mode: demo, languages, providers).

### Hospital Staff / Doctor Portal
- `POST /api/v1/staff/login`: Login with staff code (`demo-staff-123`). Sets `medibrief_staff_session` cookie (rate-limited).
- `POST /api/v1/staff/logout`: Revokes staff session and clears cookie.
- `POST /api/v1/staff/appointments`: Issues a new appointment with an opaque token (`TK-XXXX-XXXX`) and hint.
- `GET /api/v1/staff/appointments`: Retrieves queue items (`QueueItem[]` with token hint, status, and urgent flag).
- `GET /api/v1/staff/appointments/{id}`: Detailed record with brief, messages, documents, and review. Protected by pre-share and withdrawal barriers.
- `GET /api/v1/staff/appointments/{id}/documents/{doc_id}`: Downloads authorized attachment binary with `nosniff` and `Content-Disposition: attachment`.
- `POST /api/v1/staff/appointments/{id}/verify`: Submits physician verification review with mandatory amendment rationales (`Idempotency-Key` supported).

### Patient Portal
- `POST /api/v1/patient/session`: Claims appointment using token. Requires `notice_accepted: true`. Sets `medibrief_patient_session` cookie.
- `POST /api/v1/patient/logout`: Revokes patient session and clears cookie.
- `GET /api/v1/patient/intake`: Returns current `IntakeState` (active question, messages, fields, revision, urgent status, documents).
- `POST /api/v1/patient/messages`: Submits answer to current question. Validates `expected_revision`, detects urgent symptoms, extracts evidence (`client_request_id` retry supported).
- `POST /api/v1/patient/skip`: Skips current question (if skippable) and records field as `unknown`.
- `POST /api/v1/patient/urgent/ack`: Acknowledges conservative urgent symptom advisory.
- `POST /api/v1/patient/documents`: Multipart file upload (PDF/PNG/JPEG, max 10MB, max 3 files per appointment). Allowed only prior to brief confirmation.
- `GET /api/v1/patient/documents/{id}`: Downloads patient's own attachment binary.
- `GET /api/v1/patient/brief`: Generates deterministic clinical narrative brief from recorded fields.
- `POST /api/v1/patient/brief/corrections`: Corrects a specific field; preserves correction message in evidence, increments revision, and clears confirmation.
- `POST /api/v1/patient/brief/confirm`: Patient confirms current brief snapshot. Requires urgent advisory acknowledgment if flagged.
- `POST /api/v1/patient/brief/share`: Consents to share confirmed brief with hospital staff (`Idempotency-Key` supported).
- `POST /api/v1/patient/brief/withdraw`: Withdraws sharing consent prior to verification, immediately blocking doctor access.

---

## 5. Automated Test Suite

Run the full pytest suite (68 automated unit, API contract, security, and integration tests):

```bash
cd backend
PYTHONPATH=. .venv/bin/pytest -v tests/
```

### Test Coverage Overview
- `test_l01_config_db_auth.py`: DB schema, health, config, staff login, token generation, single-claim, synthetic notice gate, cookie separation.
- `test_l02_auth_state.py`: Session expiration, CSRF middleware, rate limiting, pre-share access barrier, state machine transitions, audit logging.
- `test_l03_intake.py`: Deterministic question progression, evidence extraction, skippable rules, uncertainty detection, urgent symptoms & ack.
- `test_l04_share_doctor.py`: Brief generation, corrections, confirmation, consented sharing, withdrawal, doctor review & immutability.
- `test_l05_documents.py`: Magic byte content validation, 10MB limit, 3-file count cap, path traversal prevention, pre-share & post-withdrawal download isolation.
- `test_l06_verification.py`: Full end-to-end patient-to-doctor lifecycle, urgent symptom gate, withdrawal revocation, and seed data verification.
