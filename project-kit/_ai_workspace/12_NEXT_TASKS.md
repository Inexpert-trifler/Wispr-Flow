# Next tasks and dependency board
All tasks proposed TODO (except planning pack prepared). Priority P0 unless marked P1. B-00 gate before parallel work. IDs stable.

## Bootstrap / Shruti
B-00 audit, ratify decisions, map paths, scaffold shared types/routes/fixtures and public contract; publish base SHA. Acceptance: agreed tree and contract, dev startup or documented blockers. Dependencies: none.
H-01 root Compose, Nginx, env defaults and CI/build scripts; acceptance key-free startup. Dependency B-00; backend readiness for final smoke.
H-02 doctor login/token issue/queue; acceptance auth errors, token display, polling; B-00, L-01/02 for real integration.
H-03 doctor shared brief, provenance, attachments, review; acceptance pre-share gated and verified revision visible; L-04/05 for integration.
H-04 shared API adapter, route wiring, cross-role test; acceptance no invented fields; B-00, S/L PRs.
H-05 final integration + fresh clone Docker + security/consent checks; acceptance release checklist evidence; H-01..04, S-05, L-06.
H-06 pitch deck, YouTube demo, README, public repo verification; H-05 for actual claims. H-07 submission and optional HTTPS live link (P1 deploy); verified link/deck and team signoff. No automated submit.

## Saransh / patient frontend
S-01 onboarding/token/language/notice/consents, session resume; B-00, L-01 for live tests.
S-02 voice adapter and conversation UI, STT/TTS, text fallback, skip/pause/error; S-01, L-03 for live tests.
S-03 upload UI, summary and field-level voice/text correction; S-02, L-03/05.
S-04 confirmation/share/withdraw, urgent warning and accessibility; S-03, L-04.
S-05 patient tests, synthetic demo script, integration handoff; S-01..04, H-04. S-06 P1 broaden Kannada/accents only after core green.

## Lakshya / backend
L-01 persistence/schema, config/health, staff login/token, patient claim/consents; B-00.
L-02 auth guards, rate limits, state validation, tests and audit; L-01.
L-03 deterministic question engine/messages/skip/draft/correction, uncertainty/urgent handling; L-01/02.
L-04 confirm/share/withdraw, staff queue/detail/verify and revision/idempotency; L-03.
L-05 secure synthetic attachment upload/download, metadata; L-01/02, integrate revision with L-03/04.
L-06 backend tests, negative cases, integration handoff; L-01..05. L-07 P1 optional OCR/provider after core green; no fake extraction.

## Schedule (IST, proposed)
Nov 28 evening: B-00 and parallel L-01/02, S-01/02, H-01/02 against frozen fixtures. Nov 29: finish core branches, incremental merge, S-03/04, L-03..05, H-03/04. Nov 30 morning: P0 freeze, S-05/L-06/H-05; afternoon deck/video; target submit by 8 PM before 11:59 PM deadline. If behind, cut P1, not consent/auth/Docker. No time estimates guaranteed.

## Prompt order
Use 21_PROMPT_WORKFLOW.md and per-role prompt folders. H-04 integrates S-01..04 and L-01..05 incrementally; it does not depend on S-05 or L-06 completion. Final verification follows integration. P1 is optional and cannot delay mandatory release checks.
