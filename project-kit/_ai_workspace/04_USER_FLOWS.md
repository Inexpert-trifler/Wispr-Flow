# User flows and state transitions
## Patient happy path
1. Open /patient?token=... (QR may encode short-lived token); select language, read synthetic-only notice and voice processing notice. Start intake by token. Server claims token and issues patient session cookie. Do not leave token in URL/history after claim.
2. /patient/intake displays current question, mic and text controls. User speaks or types. Final transcript can be edited before Send. Backend records answer + question ID, updates fields, returns next question and any urgent notice. UI reads question aloud when opted in.
3. Patient skips optional question or uploads permitted synthetic file. If unknown/uncertain, explicitly preserve uncertainty. User can pause and resume from session cookie; no audio kept by default.
4. /patient/review displays draft summary, field sources and missing values. Correct via selected field + voice/text; backend updates revision. Example: duration 3 days -> 5 days. Read back; confirm current revision; checkbox/share action separately consents to doctor sharing.
5. /patient/done displays shared state, appointment token, instruction to meet staff/doctor. Do not imply clinician has seen the brief. Can request withdrawal before verification; after verification staff handles request in full-product process.

## Doctor flow
/doctor/login -> /doctor queue -> issue synthetic appointment token or select existing token -> show only token and status until share -> /doctor/patients/:id renders shared revision with transcript, attachment and source status -> physician amendment + verify -> reviewed state. Poll queue/details every 3 seconds while visible; no duplicate rows. Staff-only routes protected server-side; no trust in frontend flag. Demo login clearly labeled, never enable with real data.

## Alternative / failure paths
- Mic denied/unsupported/network: preserve draft, expose text immediately; TTS unavailable -> visual question; stop audio on route change. No automatic microphone activation.
- Token invalid/expired: retry or ask staff. Session expired: ask staff; no exposure of prior patient data. Reload resumes via valid session.
- Missing data / skip: record unknown; do not treat as no symptoms/allergies. Unknown medication -> confirm or mark uncertain.
- Urgent phrase: persistent patient message to contact staff now; stop routine next question until acknowledgement; staff alert only if separately consented to alert or after share. If no alert consent, display patient warning only. Not a triage score or monitored emergency service.
- Upload invalid/too large: reject with clear error; still continue intake. Failed submit: no false success; retry with same idempotency key. Stale revision: reload and reconfirm; no lost updates.
- Consent declined: no brief/transcript/doc access by doctor. Withdrawal before verify revokes access; prior clinician notes if any retained as audit-only in restricted system. Demo reset clears synthetic data only.

## State machine
ISSUED -> INTAKE -> DRAFT -> CONFIRMED -> SHARED -> VERIFIED. DRAFT/CONFIRMED -> DRAFT on correction (revision increment); SHARED -> WITHDRAWN before verify; ISSUED -> EXPIRED on token TTL. Urgent flag orthogonal to state. Only backend can transition; reject other transitions with 409. Shared patient record immutable to patient; clinician amendments create verified snapshot rather than mutate evidence.
