# Approved scope register (pending team ratification)
No explicit team approval has been received. Treat this as the proposed frozen Round 2 baseline; Shruti records ratification in D-001 and communicates the version before work. P0 means submission-critical; P1 is stretch only after P0 passes. Full-product items are not promises for Round 2.

## P0 / Round 2
- Patient token + language + consent notice; browser microphone and TTS integration where available; typed fallback; editable transcript; one-question intake and structured brief; correct duration/medications/etc; confirm current revision then share.
- Backend session state, persistent SQLite synthetic records, deterministic key-free intake engine, urgent warning and consent-gated staff flag; demo doctor login, queue, share gating, review/verification, audit event trail.
- Optional document attachment workflow with synthetic sample; no claimed extraction unless real verified output. Upload may be skipped; secure type/size limits.
- English and Hindi UI/intake prompts; selectable Hinglish/mixed flow with tested scripted utterances; Kannada selection with translated intake and text fallback, explicitly label unvalidated speech if not tested. Core loop must be runnable in text without a provider.
- Public repo, Docker Compose root port 3000, no .env/keys, .env.example, actual README, original substantive code ~300+ lines, YouTube <=3 min, selectable-text deck <=30 pages/10 MB.

## P1 / stretch
Actual local OCR for images or PDFs with uncertainty and page evidence; optional configurable AI provider; broader Kannada/accents testing; polished QR token distribution; HTTPS public demo; near-real-time queue (polling already P0). No feature added if it threatens P0.

## Full product / after Round 2
Clinician-approved protocols and multilingual validation, consent/retention and legal review, tenant identity, production RBAC, secure object storage and encryption/key management, robust STT/TTS provider adapters and local/offline alternatives, OCR with human review, audit exports, clinic scheduling integration, security/accessibility testing, supervised pilot and monitoring. No clinical launch without clinical/legal/security gates.

## Full-product release stages (future, proposed)
- F1 supervised clinic pilot: clinician-approved question catalogue with language-specific review, staff onboarding, consent policy and withdrawal workflow, production identity, audit logs and deletion/retention. Exit: clinical/legal/security signoff, supervised synthetic testing and approved pilot protocol.
- F2 validated voice and document service: provider abstraction, measured language/accents/noise performance, human review for OCR and uncertain extraction, interruption/resumption, cost and availability monitoring. Exit: clinician-verified accuracy/critical-error review, accessibility and provider failover tests.
- F3 multi-clinic platform: tenant isolation at data/API level, clinic scheduling/token administration, secure backups/restore, operational alerts, access reviews and audit exports; no EHR writeback without separate approval. Exit: cross-tenant negative tests, penetration testing and incident playbook drills.
- F4 commercial rollout: measured pilot outcomes, onboarding and support playbooks, tested unit economics, pricing validated with buyers, legal and clinical governance maintained. Exit: signed readiness review; no assumed clinical benefit or pricing until evidence.

## Explicit exclusions
Autonomous diagnosis/prescription, treatment recommendation, emergency dispatch, symptom-based ranking or false assurance, EHR/insurance/billing, real patient data in prototype, long-running background recording. Changes require D-ID, owner, impact and approval; do not silently expand scope.
