# Release checklist | all unchecked until verified
## Product and safety
- [ ] Synthetic demo only; clear label and non-diagnostic notice; voice processing consent; no audio retention.
- [ ] Patient starts from valid token; invalid/expired/claimed rejected; text fallback; actual voice + readback where supported; locale limitations disclosed.
- [ ] Follow-up questions, skip/unknown, correction from 3 to 5 days, source evidence, current-revision confirmation, separate share consent.
- [ ] Doctor cannot read brief/transcript/files before share; decline and withdrawal verified; cross-appointment access denied.
- [ ] Urgent staff-contact warning, alert consent behavior, no reassurance/diagnosis; stale revision and duplicate retry tests.
- [ ] Optional synthetic document limits, private download and accurate extraction status; physician review/amendment preserves originals.
- [ ] Browser/device, keyboard and mobile layout tested; no unresolved critical defects.

## GitHub and Docker (mandatory)
- [ ] Repo public; no secrets, real patient data, private coordination files or local DB; substantive original code ~300+ lines (exclude generated/vendor files).
- [ ] Tracked docker-compose.yml maps app port (3000:80 proposed); Dockerfile(s), lockfiles, .env.example include all used vars; README accurate.
- [ ] Fresh clone into separate directory without .env or keys, run docker compose config then docker compose up --build; open http://localhost:3000; actual app visible; /api/v1/health OK; synthetic end-to-end flow works. Run exact docker compose up on resulting clone; no missing external dependencies. Record actual outputs and shutdown.
- [ ] Verify architecture works on target Docker platform; no hardcoded local path; persistent storage works; demo reset only synthetic.
- [ ] Review git ls-files and staged diff; final main SHA/tag recorded; keep public until Round 2 results or Round 3 ends if shortlisted.

## Submission
- [ ] YouTube public/unlisted, <=3 minutes, shows real working prototype and actual voice where feasible; verify incognito playback. No real patient data.
- [ ] Pitch PDF <=30 pages/10 MB; selectable text covers problem/solution, target users/addressable market, dependencies/cost/outage risk, launch plan; source claims and label assumptions/targets. This internal documentation PDF is NOT the pitch deck.
- [ ] Optional public HTTPS demo same version as repo; stable through evaluation, synthetic only, mic permissions tested, no secrets. Skip if not reliable; optional bonus only.
- [ ] Team signoff, final repo URL/video URL/PDF verified, one member submits once before Nov 30 11:59 PM; save confirmation. Target 8 PM buffer. Verified submission cannot change; failed link checks may revert to draft before deadline, not guaranteed Docker retry.

## Production gate (not Round 2)
- [ ] Clinician-approved intake and urgency protocol, clinical validation and oversight; privacy/legal review and appropriate approvals; strong authentication/tenant isolation; encryption, retention/deletion, incident response, accessible validated multilingual speech, vendor and security review. No real patient use until all approved.

## Coordination gate
- [ ] Every required task has an actual verification/handoff record and reviewed merge evidence; no stale private context or unresolved contract mismatch. Human submission only.
