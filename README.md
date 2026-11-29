# 🩺 MediBrief AI

> **Multilingual Voice-First Clinical Intake & Pre-Consultation Synthesis Platform**  
> *Accelerating OPD Workflows & Empirical Data Provenance for Indian Healthcare*

---

## 🌟 Executive Overview
**MediBrief AI** bridges the critical communication gap between patients and physicians in busy Indian hospital OPDs. Using voice-first multi-lingual AI (supporting Hindi, Kannada, Tamil, and English with regional dialect resilience), MediBrief AI conducts structured pre-consultation intake interviews before the patient enters the consultation room.

The platform synthesizes structured clinical briefs with **explicit data provenance tracking** (`patient_reported` vs `document_extracted`), alerts doctors to urgent symptoms, provides a physician dashboard with clinical amendment controls, and enforces strict pre-share privacy rules.

---

## 🚀 Quickstart & Local Deployment

MediBrief AI requires **zero external cloud setup or API keys** to run locally in Demo Fixture Mode.

### 1. Prerequisites
- [Docker](https://www.docker.com/) & Docker Compose
- Node.js 20+ (for local test execution)

### 2. Boot Application
Clone the repository and run:
```bash
docker compose up --build
```

### 3. Access Portals
- **Patient Portal**: `http://localhost:3000`
- **Doctor Portal**: `http://localhost:3000` (Click "Doctor Portal" in top navigation)
- **Backend API & Health Check**: `http://localhost:8000/health`

---

## 🏗️ Architecture & Technology Stack

- **Frontend**: React 18, TypeScript, Vite SPA with custom design tokens.
- **Backend**: FastAPI (Python 3.11) with Uvicorn.
- **Reverse Proxy**: Nginx Alpine multi-stage container forwarding `/api/v1/` requests to backend.
- **Voice & Speech**: Web Speech API (`SpeechRecognition` & `SpeechSynthesis`) with localized locale matching (`hi-IN`, `kn-IN`, `ta-IN`, `en-US`) and text-entry fallback.
- **Testing**: Node CommonJS test runner suites with zero external test framework overhead.

---

## 🩺 Core Capabilities

1. **Multi-Lingual Voice Intake**:
   - Conducts conversational intake interviews in Hindi, Kannada, Tamil, and English.
   - Preserves exact verbatim user transcriptions with manual editability.

2. **Structured Brief & Provenance Badges**:
   - Categorizes clinical fields (`chief_complaint`, `duration`, `medications`, `allergies`, `history`).
   - Labels field provenance (`patient_reported` vs `document_extracted`) and certainty status (`known`, `uncertain`, `unknown`).

3. **Synthetic Medical Document Upload**:
   - Accepts synthetic lab reports (PDF/JPG, max 10MB) and extracts structured values.

4. **Physician Verification Dashboard**:
   - 5-second auto-polling doctor queue filtered by appointment status (`ISSUED`, `INTAKE`, `DRAFT`, `SHARED`, `VERIFIED`).
   - Urgent alert banners for critical symptoms ("chest pain", "shortness of breath").
   - Inline Clinical Amendments Editor with mandatory rationale tracking.
   - Idempotent `VERIFIED` status confirmation.

5. **Privacy & Patient Control**:
   - Pre-share privacy rules block clinical brief displays before explicit patient consent.
   - Pre-verification patient withdrawal allows patients to revoke shared briefs.

---

## 🔬 Clinical Scope & Safety Notice

> [!IMPORTANT]
> **MediBrief AI is a pre-consultation intake assistant, NOT a diagnostic tool.**
> - The system **never** generates authoritative medical diagnoses or drug prescriptions.
> - All AI-synthesized fields require physician review, clinical amendment, and explicit verification.

---

## 🧪 Running Verification Test Suites

To execute the test suites:

```bash
# E2E Shared Integration Test
node tests/e2e/shared_integration.test.js

# Release Smoke Verification
node tests/release/smoke_verification.test.js

# Submission Materials Check
node tests/release/submission_check.test.js

# Doctor Portal Test Suites
node frontend/src/features/doctor/tests/doctor_queue.test.js
node frontend/src/features/doctor/tests/doctor_detail.test.js

# Patient Flow Test Suites
node frontend/src/features/patient/tests/run_all_tests.js
```

---

## 📄 License
MIT License. Developed for Wispr-Flow / MediBrief AI Hackathon 2026.
