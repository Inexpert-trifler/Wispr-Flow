# Risk register
Ratings qualitative: likelihood L/M/H, impact L/M/H; initial estimates, not measured. All risks OPEN until evidence. Owner must record mitigation and residual risk.

| ID | Risk | L/I | Owner | Mitigation / gate |
|---|---|---|---|---|
| R1 | Incorrect or omitted medical fact | H/H | Lakshya | evidence IDs, unknown states, patient confirmation, physician verification; no clinical launch without validation |
| R2 | Urgent symptom missed or false assurance | H/H | Lakshya | conservative illustrative phrase rules, direct staff contact, no triage claims; clinician validation before pilot |
| R3 | Speech failure, accents, noise | H/H | Saransh | push-to-talk, editable transcript, repeat, typed fallback, test actual locales |
| R4 | Sensitive voice sent to browser/provider | M/H | Saransh | explicit notice/consent, text alternative, synthetic only; no raw audio retention |
| R5 | Unauthorized patient/document access | M/H | Lakshya | server ownership checks, share gates, private uploads, negative tests |
| R6 | Secret leak/public repo or logs | M/H | Shruti | ignore env, scan tracked files, synthetic fixtures, rotate if exposed |
| R7 | Docker fails without keys | M/H | Shruti | defaults, fresh clone no env, verify port and core path |
| R8 | Conflicting agents/API drift | H/H | Shruti | path owners, contract freeze, PR gates, shared board |
| R9 | Provider cost/outage | M/M | Lakshya | rules baseline, timeouts, adapters; estimate cost after measured usage |
| R10 | Poor OCR or malicious file | M/H | Lakshya | limits/content validation; label unverified, attachment-only P0, sandbox before real use |
| R11 | Scope creep/deadline | H/H | Shruti | freeze P0, cut P1, submit buffer |
| R12 | Unsupported market/impact claims | M/M | Shruti | sourced context, pilot assumptions, no fabricated results |
| R13 | Staff workload or low adoption | M/H | Shruti | interviews, assisted intake, measure review burden |
| R14 | Production privacy/legal exposure | H/H | Shruti | synthetic-only demo, clinical/legal/security review before real launch |

Residual high risks are acceptable only for labeled synthetic prototype, not clinical deployment. Escalate any access breach or unsafe output immediately and block release until corrected.
