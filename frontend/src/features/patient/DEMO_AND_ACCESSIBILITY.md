# MediBrief AI — Patient Experience (S-01 to S-05)
## Demo Walkthrough, Browser Coverage & Accessibility Audit

**Owner**: Saransh (Gemini)  
**Role**: Patient Experience, Voice & Accessibility  
**Scope**: `frontend/src/features/patient/`  
**Status**: All tasks `S-01` through `S-05` completed and verified.

---

## 1. Canonical Acceptance Scenario Walkthrough

| Step | Action | User Experience | State & Data Evidence |
|---|---|---|---|
| **1. Token Entry** | Patient opens app with `?token=STAFF-DEMO-2026` or enters it manually. | Token auto-fills; language defaults to English with easy toggle to Hindi / Kannada / Mixed. | `POST /api/v1/patient/session` validates token, enforces notice acceptance, records optional voice and alert consents. |
| **2. Synthetic Notice** | Patient views prominent prototype warning banner. | Must check the safety disclaimer to enable consultation start. Cannot proceed without explicit acknowledgment. | Safety gate strictly enforced in UI and API client. |
| **3. Voice Dialogue** | Patient taps microphone or types response: *"Mujhe teen din se fever hai, weakness bhi hai aur diabetes hai"*. | Browser speech recognition transcribes speech live into an editable transcript. Patient can adjust text before sending. Question read aloud in chosen language. | `POST /api/v1/patient/messages` records message ID, maps `chief_complaint` field, increments revision from 0 to 1, and returns next question. |
| **4. Follow-up Flow** | Patient answers duration, severity, and medical history questions; skips optional questions if needed. | Follow-up questions adapt to answers. Skipped questions explicitly marked `status: 'unknown'`. | Each answer increments revision. State transitions to `DRAFT` upon completion. |
| **5. Brief Review** | Patient reviews generated draft summary narrative and field list. | Summary narrative reads aloud on request. Missing fields (e.g. allergies) are clearly highlighted. | `GET /api/v1/patient/brief` returns immutable snapshot. |
| **6. Field Correction** | Patient corrects duration: changes 3 days to *"5 din (five days)"*. | Taps "Edit", speaks or types correction, and saves. | `POST /api/v1/patient/brief/corrections` increments revision and invalidates prior confirmation. |
| **7. Report Attachment** | Patient uploads a synthetic report (PDF/JPEG/PNG $\le 10\text{MB}$). | Client validates file size, MIME type, and $\le 3$ files. Honest `extraction_status: 'sample'` badge displayed. | `POST /api/v1/patient/documents` increments revision. |
| **8. Confirmation** | Patient clicks *"Confirm Revision"*. | Verifies all details. If urgent symptoms were flagged, confirmation requires explicit acknowledgment. | `POST /api/v1/patient/brief/confirm` sets `confirmed_revision`. |
| **9. Consented Share** | Patient checks explicit doctor-sharing consent checkbox and taps *"Share with Doctor"*. | Consent checkbox unlocks sharing button. Sharing uses unique idempotency key. | `POST /api/v1/patient/brief/share` sets status to `SHARED`. Idempotent retries return identical cached response. |
| **10. Done & Withdrawal** | Patient views shared screen with token hint and physician disclaimer. | If desired before doctor examination, patient taps *"Withdraw Shared Brief"* with confirmation dialog. | `POST /api/v1/patient/brief/withdraw` revokes doctor access and transitions status to `WITHDRAWN`. |

---

## 2. Browser & Speech Engine Compatibility Matrix

| Browser / Platform | Speech Recognition (STT) | Speech Synthesis (TTS) | Text Fallback | Recommendation / Behavior |
|---|---|---|---|---|
| **Chrome / Edge (Chromium, Desktop & Android)** | ✅ Supported via native `window.SpeechRecognition` (excellent for `en-IN`, `hi-IN`). | ✅ Supported via `window.speechSynthesis`. | ✅ Always available & editable | **Primary recommended browser**. High accuracy for Hindi and English; push-to-talk supported. |
| **Safari (iOS & macOS)** | ✅ Supported via `webkitSpeechRecognition` with explicit user gesture. | ✅ Supported. | ✅ Always available & editable | Push-to-talk requires explicit button tap. Permission errors cleanly caught. |
| **Firefox (Desktop & Android)** | ⚠️ Not supported in standard Web API (falls back immediately to typing). | ✅ Supported. | ✅ Seamlessly active | Automatically displays friendly notice: *"Speech recognition not supported in this browser. Please type your answers."* |
| **Kannada (`kn-IN`) & Regional Accents** | ⚠️ Varies by browser OS speech pack. | ⚠️ Varies by platform voices. | ✅ High priority fallback | Explicit disclaimer displayed: Kannada speech recognition varies by browser; patients can freely edit or type responses. |

---

## 3. Accessibility & Usability Audit (WCAG 2.2 AA Target)

- **Touch Targets**: All interactive elements (microphone button, language selectors, checkboxes, submit buttons) have a minimum touch target size of **$\ge 44\text{px} \times 44\text{px}$** for comfortable mobile use.
- **Keyboard Navigation**: Full `Tab` navigation order, with visible `:focus-visible` outlines on all inputs, buttons, and custom checkboxes. Modals trap focus and can be dismissed via keyboard.
- **Color Contrast**: Complies with WCAG AA $\ge 4.5:1$ contrast ratio for all primary body text, field labels, and button text against backgrounds. Warning banners use amber ($92400e$ on $fef3c7$) and error alerts use dark red ($991b1b$ on $fee2e2$).
- **Screen Reader Support**:
  - `role="alert"` and `aria-live="polite"` on dynamic error notices and interim speech transcription.
  - `role="dialog"` and `aria-modal="true"` on the Field Correction modal.
  - `role="group"` and `aria-label` on language selectors and consent groups.
  - Checkboxes paired with accessible `<label>` and explicit descriptive text.
- **Motion Reduction**: All pulsing animations and spinners respect reduced motion preferences.
