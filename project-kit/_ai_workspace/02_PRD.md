# Product requirements document
Product: MediBrief AI | v1.1 | Round 2 prototype + full-product roadmap

## Goal and non-goals
Deliver a complete, demonstrable patient-to-doctor intake loop before the deadline. Full product vision includes reliable multilingual voice, document extraction, secure clinic onboarding, auditability and real-world deployment. Exclude diagnosis, prescribing, autonomous medical decisions, emergency dispatch, billing, insurance, EHR writeback and real patient use from the prototype.

## Functional requirements
- FR-01 Token entry: patient opens QR-compatible /patient route, selects language (en-IN, hi-IN, kn-IN, mixed hi/en), reads synthetic-data notice, enters issued token; invalid/expired/used token is handled. Staff generates a demo token. No patient account required in prototype.
- FR-02 Intake: microphone push-to-talk, final transcript, editable text input, clear listening/processing/error states; allow skip and resume same browser session. TTS asks one question; stop playback before listening. Explicitly disclose if voice processing may leave device; user may decline and type.
- FR-03 Structured collection: chief complaint, onset/duration, severity as reported, relevant history, medications, allergies, prior treatments and concerns. Unknown != none. Ask confirmation of uncertain terms/numbers; store source evidence and missing fields. Prototype questions are illustrative, not clinician-approved until reviewed.
- FR-04 Document upload: optional image/PDF, file type/size validation, private storage and attachment metadata. Round 2 may support attachment-only + clearly marked sample extraction; actual OCR is stretch. Show originals to authorized doctor only after sharing; uncertain OCR remains unverified.
- FR-05 Summary: generate draft from captured evidence; user sees and hears plain-language summary where speech supported; correct fields by voice or text with transcript; show missing fields. Revision invalidates old confirmation. No diagnosis or inferred facts.
- FR-06 Share: explicit patient confirmation of current revision and separate consent to share; atomic server validation; patient sees success; retry is idempotent. Before sharing, doctor queue shows only appointment token/status, not content. No automatic sharing.
- FR-07 Doctor: staff demo login, queue of tokens and status; select shared patient to view structured brief, original transcript and documents; source badges patient-reported/document-extracted/physician-verified; amend with rationale and mark reviewed; retain original versions; reject stale updates.
- FR-08 Safety: at any turn, potential urgent symptom language interrupts next prompt, directs patient to contact staff immediately; show persistent patient warning and staff-review flag subject to documented consent rules. No emergency monitoring guarantee, diagnosis or treatment. If not consented to alerts, instruct patient directly and do not transmit medical data.
- FR-09 Reliability: key-free default, no .env required, main screen and synthetic end-to-end text flow work after Docker startup. Browser speech where available; typed fallback always usable. Demo versus live provider clearly labeled.
- FR-10 Full release: real clinic onboarding, role and tenant isolation, policy/consent management, validated speech and clinical intake, encrypted transport/storage, incident response, retention/deletion, accessibility and local language quality checks before any real patient use.

## UX acceptance
Mobile patient flow at 360px width with readable text, large controls (target >=44px), keyboard navigation and visible focus; doctor dashboard desktop-first, usable on tablet. No inaccessible color-only signals; teal/white clinical visual language; honest empty/loading/error states. Text entry is never hidden behind voice. No real patient names or uploads in public demo.

## Outcome and evaluation
Use a scripted synthetic fever case with diabetes, uncertain medication, corrected duration 3 -> 5 days, optional synthetic report, explicit share and physician amendment. Also demonstrate declined consent, urgent warning and mic failure. Compare manual versus assisted intake with a clinician-approved rubric later; count only validated observations. Round 2 acceptance is the release checklist, not achievement of pilot targets.
