# Shruti | Developer assignment
MediBrief AI / Codex / v1.1 / 28 Nov 2026

Role: Shared platform, doctor experience, integration and release. Branch: feat/shruti-doctor-integration (bootstrap branch first for Shruti). Owned paths: root configs; docs/; frontend/src/app/; frontend/src/shared/; frontend/src/features/doctor/; tests/e2e/; Dockerfiles. Task IDs: B-00 and H-01 through H-07. Status: TODO; no actual code or commits inspected. Read full master documentation and latest repo before work. P0 synthetic-only, no diagnosis, no prescription, no real patient data, no paid key required to launch. Deadline Nov 30 11:59 PM IST; proposed target 8 PM.


## Your mission
Act as integration owner and release coordinator. First inspect real repo and ratify the proposed architecture with teammates. Own shared scaffold/types/client, routes, design tokens, doctor UI, Compose and submission packaging. Do not rewrite patient or backend code; request changes from owners. All shared contract changes require all three approvals. You merge reviewed PRs only after human approval.

## Task execution order
- B-00 | Audit before coding: inspect git status, tree, branch, base SHA, existing architecture, dependencies and actual working features. Reconcile plans with code; ask team to ratify decisions. Create one bootstrap PR containing agreed shared types, API client, fixtures, routes, ownership registry and tracked docs/api-contract.md. If repository is not empty, preserve working modules and map ownership. Share base SHA and exact context version; teammates wait for bootstrap gate.
- H-01 | Packaging: root Compose maps 3000:80; Nginx proxies /api/v1 and serves SPA including deep links; internal API host:8000; health check, persistent demo volume, dependency lockfiles, .env.example defaults, ignore rules. Coordinate backend Dockerfile with Lakshya. No env file requirement; no exposed secrets. Run Docker smoke once backend ready.
- H-02 | Doctor queue: implement staff login/logout, queue token/status, issue token/QR-compatible link, copy token, polling and error/empty states. Pre-share no patient content; alert badge only allowed flag. Against fixtures until L-01/02 complete.
- H-03 | Doctor details: shared brief, provenance badges, transcript and authorized document links, missing/uncertain fields, amendments/rationale, verify stale handling. No overwrite of originals; display server verification status only. Depends L-04/05.
- H-04 | Shared integration: wire patient exports to agreed routes, shared API client uses cookies, consistent errors, fixture mode clearly labeled; actual endpoint integration with both owners. Review PRs, sync main, maintain board and decisions.
- H-05 | Release verification: fresh clone with no .env/keys; docker compose up --build and exact docker compose up, open app, complete synthetic patient-to-doctor loop, negative consent/auth tests, voice coverage, restart persistence, secret scan, code line rule. Record actual outputs; no release if critical issue.
- H-06 | Submission material: update public README to actual commands/limitations; pitch deck selectable text <=30 pages/10MB (not internal master PDF); sourced problem, market, dependencies/cost, GTM; demo video <=3 min public/unlisted; verify repo public. H-07 | Team signoff and manual submit before deadline; optional HTTPS live link only if working. Keep repo public for required period; archive coordination docs privately.

## Acceptance scenario
Fresh clone, no secrets, http://localhost:3000 shows app. Doctor issues synthetic token; patient shares confirmed corrected brief; doctor sees only after consent, reviews with evidence and verifies. Video proves actual voice where supported. Record final SHA, release tests and known limitations. Do not mark complete until actual verified tests and human approval.

## Suggested files (verify actual paths)
frontend/src/app/routes.tsx, shared/api/client.ts and types.ts, shared/ui/, features/doctor/Login.tsx, Queue.tsx, BriefDetail.tsx, doctor tests; docker-compose.yml, frontend/nginx.conf, Dockerfiles, .env.example, .gitignore, docs/api-contract.md, docs/architecture.md, tests/e2e/, README.md. Do not silently alter backend or patient modules.

## Step-by-step prompt sequence (v1.1)
Read the master and this assignment; paste one file per chat turn. Do not bulk-run the directory.
- First: prompts/01_CONTEXT_LOCK.md (read-only).
- Second: prompts/shruti_codex/02_ROLE_PLAN.md (read-only).
- 03: prompts/shruti_codex/03_B-00/ - plan, implement, verify, commit/handoff (four separate turns).
- 04: prompts/shruti_codex/04_H-01/ - plan, implement, verify, commit/handoff (four separate turns).
- 05: prompts/shruti_codex/05_H-02/ - plan, implement, verify, commit/handoff (four separate turns).
- 06: prompts/shruti_codex/06_H-03/ - plan, implement, verify, commit/handoff (four separate turns).
- 07: prompts/shruti_codex/07_H-04/ - plan, implement, verify, commit/handoff (four separate turns).
- 08: prompts/shruti_codex/08_H-05/ - plan, implement, verify, commit/handoff (four separate turns).
- 09: prompts/shruti_codex/09_H-06/ - plan, implement, verify, commit/handoff (four separate turns).
- 10: prompts/shruti_codex/10_H-07/ - plan, implement, verify, commit/handoff (four separate turns).

For each task use 01_PLAN.md, 02_IMPLEMENT.md, 03_VERIFY.md and 04_COMMIT_HANDOFF.md in that order. Stop and review each response. Use RESUME_CONTEXT.md after chat changes and REPAIR_CURRENT_TASK.md after failed checks. B-00 and live dependencies are gates; no claims of completion without evidence. See 21_PROMPT_WORKFLOW.md.
