# Architecture and product decision records
Status legend: PROPOSED, ACCEPTED, SUPERSEDED, REJECTED. All below proposed pending team approval; product non-diagnosis and hackathon constraints are supplied requirements.

- D-001 Scope: freeze P0 prototype with synthetic-only records; defer production clinical rollout. Rationale deadline and safety. Owners all; approver team.
- D-002 Stack: React/TS/Vite + FastAPI/SQLite + Nginx/Compose, reuse existing app if found. Rationale lightweight, key-free. Owner Shruti; reviewers Lakshya/Saransh. Alternative existing stack. Audit before ratification.
- D-003 Voice: browser STT/TTS with explicit processing consent, text fallback; optional provider off by default. Risk availability and code-switching. Owner Saransh; reviewer Lakshya.
- D-004 API v1/state: same-origin role cookies, immutable brief snapshots, revision checks, separate confirmation/share, staff visibility gate. Owner Lakshya; all review.
- D-005 Work split: Saransh patient UI, Lakshya backend, Shruti doctor/integration/release, one merge owner. Owner Shruti; all agree.
- D-006 Docs: local-only _ai_workspace ignored from initial commit; private snapshot + board; public README/contracts tracked. Owner Shruti; all agree.
- D-007 Provider/OCR: attachment-only P0, local OCR/provider P1 if working; no invented extraction. Owners Lakshya/Saransh.

## New record template
ID/date/status / context / options / decision and rationale / impacted files/API version / owner/reviewers / migration and tests / rollback / approval evidence. Never silently revise an accepted decision; supersede with new ID. Clinician approval is a separate release gate, not a developer decision.

- D-008 (PROPOSED): use separate read-only context/role plans and four gated prompts per task. Rationale: avoid bulk code generation and cross-owner changes. No API or data model change. Team ratification at B-00.
