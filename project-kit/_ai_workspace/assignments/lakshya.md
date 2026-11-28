# Lakshya | Developer assignment
MediBrief AI / Gemini / v1.1 / 28 Nov 2026

Role: Backend, structured intake and security. Branch: feat/lakshya-backend (bootstrap branch first for Shruti). Owned paths: backend/app/; backend/tests/; backend/requirements.txt. Task IDs: L-01 through L-07. Status: TODO; no actual code or commits inspected. Read full master documentation and latest repo before work. P0 synthetic-only, no diagnosis, no prescription, no real patient data, no paid key required to launch. Deadline Nov 30 11:59 PM IST; proposed target 8 PM.


## Your mission
Implement the authoritative backend and tests. Own FastAPI app, schemas, database, auth/session guards, deterministic intake, documents, share/review APIs. Do not build a parallel frontend or change shared contract, Compose or Dockerfile without Shruti. Coordinate requirements changes with Shruti.

## Task execution order
- L-01 | Config and DB: create schema/migrations, persistent DB and private uploads, /health and /config; staff login/logout, issue opaque token/hash, patient claim and notices/consents. Test token expiration, single claim, cookie roles, no keys. B-00 required. Return exact contract shapes.
- L-02 | Authorization and state: patient appointment scope; staff-only guard, cookie separation, Origin/CSRF, rate limits, state transitions, minimal audit; error envelope. Test missing/expired role, cross-appointment reads, enumeration, forbidden before share. Depends L-01.
- L-03 | Intake: deterministic multilingual question templates, one question at a time, submitted messages, evidence-grounded field extraction (current field and only safely captured explicit facts), preserve original wording, unknown/uncertain, skip and draft, correction and revisions. Conservative illustrative urgent phrase check, persistent flag and acknowledgement, no diagnosis. Tests mixed input, duplicate request, unknown vs no, stale revision, uncertain term, urgent language. Do not claim medical-grade NLP. Depends L-02.
- L-04 | Share and doctor: atomic confirm/share with revision and consent, idempotency, queue only token/status before share, alert consent gate, withdraw before verify, protected staff detail and review amendments. Immutable brief evidence; tests pre-share/withdraw access denial, wrong revision, duplicate requests, verify race, original preservation. Depends L-03.
- L-05 | Documents: validate count/type/size/content, randomized storage, metadata, authorized own/staff download, revision integration, no arbitrary paths or executable content. Attachment-only P0; no real OCR claim. Test type spoof, oversize, traversal, cross-record access, no pre-share staff download. Depends L-02, coordinate L-03/04.
- L-06 | Backend verification: pytest unit and API integration suite, sanitized test results, schema/contract examples, seed/demo data strategy, README input for Shruti. Run real endpoints against patient and doctor UIs; review Saransh API usage. L-07 stretch only: optional OCR or provider adapter with timeout/schema/evidence validation and no-key fallback, only if P0 green.

## Acceptance scenario
Create demo staff session and issue token; claim; record synthetic messages; field evidence links to own record; correct 3 to 5 days; confirm current revision; share with consent; staff sees brief only then; verify with rationale; original evidence remains. Include tests for negative cases, urgent alert consent, withdrawal, stale and duplicate writes, persistence after restart.

## Suggested files (verify actual paths)
app/main.py, config.py, schemas.py, auth/guards.py, api/patient.py, api/staff.py, services/intake.py, services/brief.py, services/documents.py, db/schema.py, db/repository.py, tests/test_auth.py, test_intake.py, test_sharing.py, test_documents.py. Do not put clinical data in logs. Keep API route names and enums exactly aligned; request shared type changes rather than inventing fields.

## Step-by-step prompt sequence (v1.1)
Read the master and this assignment; paste one file per chat turn. Do not bulk-run the directory.
- First: prompts/01_CONTEXT_LOCK.md (read-only).
- Second: prompts/lakshya_gemini/02_ROLE_PLAN.md (read-only).
- 03: prompts/lakshya_gemini/03_L-01/ - plan, implement, verify, commit/handoff (four separate turns).
- 04: prompts/lakshya_gemini/04_L-02/ - plan, implement, verify, commit/handoff (four separate turns).
- 05: prompts/lakshya_gemini/05_L-03/ - plan, implement, verify, commit/handoff (four separate turns).
- 06: prompts/lakshya_gemini/06_L-04/ - plan, implement, verify, commit/handoff (four separate turns).
- 07: prompts/lakshya_gemini/07_L-05/ - plan, implement, verify, commit/handoff (four separate turns).
- 08: prompts/lakshya_gemini/08_L-06/ - plan, implement, verify, commit/handoff (four separate turns).
- 09: prompts/lakshya_gemini/09_L-07/ - plan, implement, verify, commit/handoff (four separate turns).

For each task use 01_PLAN.md, 02_IMPLEMENT.md, 03_VERIFY.md and 04_COMMIT_HANDOFF.md in that order. Stop and review each response. Use RESUME_CONTEXT.md after chat changes and REPAIR_CURRENT_TASK.md after failed checks. B-00 and live dependencies are gates; no claims of completion without evidence. See 21_PROMPT_WORKFLOW.md.
