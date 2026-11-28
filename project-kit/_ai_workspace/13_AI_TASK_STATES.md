# AI task state protocol
States: TODO -> IN_PROGRESS -> IN_REVIEW -> DONE; BLOCKED can interrupt any nonterminal state; return to TODO/IN_PROGRESS with unblock evidence. DONE only after human-approved merge and acceptance evidence. A generated diff is not DONE. Agent reports state locally; Shruti updates shared board. If task fails, preserve actual output, no fabricated tests.

| Task | Owner | Initial state | Branch | Evidence |
|---|---|---|---|---|
| B-00 | Shruti | TODO | bootstrap | repo audit pending |
| H-01 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-02 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-03 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-04 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-05 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-06 | Shruti | TODO | feat/shruti-doctor-integration | none |
| H-07 | Shruti | TODO | feat/shruti-doctor-integration | none |
| S-01 | Saransh | TODO | feat/saransh-patient | none |
| S-02 | Saransh | TODO | feat/saransh-patient | none |
| S-03 | Saransh | TODO | feat/saransh-patient | none |
| S-04 | Saransh | TODO | feat/saransh-patient | none |
| S-05 | Saransh | TODO | feat/saransh-patient | none |
| S-06 | Saransh | TODO | feat/saransh-patient | none |
| L-01 | Lakshya | TODO | feat/lakshya-backend | none |
| L-02 | Lakshya | TODO | feat/lakshya-backend | none |
| L-03 | Lakshya | TODO | feat/lakshya-backend | none |
| L-04 | Lakshya | TODO | feat/lakshya-backend | none |
| L-05 | Lakshya | TODO | feat/lakshya-backend | none |
| L-06 | Lakshya | TODO | feat/lakshya-backend | none |
| L-07 | Lakshya | TODO | feat/lakshya-backend | none |

Mirror these individual tasks into the shared board. Each task update includes timestamp IST, base SHA, owner, current state, acceptance checklist, changed files, tests with pass/fail/not run, blockers, PR link and merge SHA. No simultaneous agents edit same task or paths. A blocked dependency may use frozen fixture only with explicit mock label; real acceptance requires integration.

## Phase marker (not task status)
Record current prompt phase separately: CONTEXT / ROLE_PLAN / PLAN / IMPLEMENT / VERIFY / HANDOFF. All task rows remain TODO until real execution. A completed context lock is not a completed task; a local commit is not DONE.
