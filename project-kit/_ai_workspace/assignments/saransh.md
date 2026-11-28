# Saransh | Developer assignment
MediBrief AI / Gemini / v1.1 / 28 Nov 2026

Role: Patient experience and voice. Branch: feat/saransh-patient (bootstrap branch first for Shruti). Owned paths: frontend/src/features/patient/. Task IDs: S-01 through S-06. Status: TODO; no actual code or commits inspected. Read full master documentation and latest repo before work. P0 synthetic-only, no diagnosis, no prescription, no real patient data, no paid key required to launch. Deadline Nov 30 11:59 PM IST; proposed target 8 PM.


## Your mission
Build the patient-facing mobile flow only. Work against the shared API client/fixtures created in B-00. Do not implement backend routes or doctor dashboard; do not alter shared app routes, shared types, package.json or Docker config without Shruti. If a shared UI component is needed, request it or obtain explicit approval.

## Task execution order
- S-01 | Onboarding: create patient feature screens and language selector, token entry, synthetic notice, optional voice processing and staff-alert consent, claim endpoint and resume. Test invalid/expired token, refresh, no voice consent. Dependencies B-00/L-01. Deliver route components for Shruti to wire.
- S-02 | Voice: implement browser SpeechRecognition/webkitSpeechRecognition feature detection and speechSynthesis adapter, explicit user gesture, start/stop cleanup, final editable transcript, push-to-talk, replay question, text fallback, listening/processing/error states. No background recording; no guaranteed offline or Kannada accuracy. Display one question returned from server, submit question_id/revision/request ID; avoid duplicate send. Test no mic, unsupported browser, permission error, interrupted TTS, mixed-language synthetic answer. Depends S-01/L-03.
- S-03 | Documents and summary: optional synthetic upload with validation/error, show document metadata/status honestly, summary with source/missing fields, field-level correction by voice or text, readback in selected language (visual fallback). Test 3 -> 5 days and unknown medication; revision invalidates confirmation. Depends L-03/L-05.
- S-04 | Consent and safety: current-revision confirmation then separate share checkbox/action; share retry idempotency; success/withdraw; urgent notice and acknowledgement; alert consent respected; keyboard/mobile/focus checks. Depends L-04. Never show shared success on failed API.
- S-05 | Tests and handoff: test patient happy/error paths with frozen fixtures then real backend; report actual browser/language coverage, capture synthetic demo steps, review doctor UI PR for accessibility. Deliver test evidence and PR. S-06 stretch only: broaden Kannada and accent tests, localize verified prompts; explicitly state unsupported features.

## Acceptance scenario
Staff token -> Hindi/mixed selection -> consent -> speak "Mujhe teen din se fever hai, weakness bhi hai aur diabetes hai" (or use text fallback, clearly labeled) -> answer follow-ups -> correct duration to five days -> confirm -> consent/share -> doctor receives same version. Denial of mic, declined share, urgent notice and reload must behave predictably. Do not promise all languages work unless actually tested.

## Suggested files (verify actual paths)
Onboarding.tsx, IntakeScreen.tsx, ReviewScreen.tsx, DoneScreen.tsx, voice/useSpeechRecognition.ts, voice/useSpeechSynthesis.ts, components/VoiceControls.tsx, patient.css, patient tests. All under owned feature path. Shruti owns route registration and shared API; Lakshya owns questions/clinical rules. Use fixtures with explicit demo labels, not hard-coded successful API outcomes.

## Step-by-step prompt sequence (v1.1)
Read the master and this assignment; paste one file per chat turn. Do not bulk-run the directory.
- First: prompts/01_CONTEXT_LOCK.md (read-only).
- Second: prompts/saransh_gemini/02_ROLE_PLAN.md (read-only).
- 03: prompts/saransh_gemini/03_S-01/ - plan, implement, verify, commit/handoff (four separate turns).
- 04: prompts/saransh_gemini/04_S-02/ - plan, implement, verify, commit/handoff (four separate turns).
- 05: prompts/saransh_gemini/05_S-03/ - plan, implement, verify, commit/handoff (four separate turns).
- 06: prompts/saransh_gemini/06_S-04/ - plan, implement, verify, commit/handoff (four separate turns).
- 07: prompts/saransh_gemini/07_S-05/ - plan, implement, verify, commit/handoff (four separate turns).
- 08: prompts/saransh_gemini/08_S-06/ - plan, implement, verify, commit/handoff (four separate turns).

For each task use 01_PLAN.md, 02_IMPLEMENT.md, 03_VERIFY.md and 04_COMMIT_HANDOFF.md in that order. Stop and review each response. Use RESUME_CONTEXT.md after chat changes and REPAIR_CURRENT_TASK.md after failed checks. B-00 and live dependencies are gates; no claims of completion without evidence. See 21_PROMPT_WORKFLOW.md.
