# MediBrief AI - Submission Package & Demo Script

## 📌 Submission Overview
- **Project Name**: MediBrief AI
- **Repository**: `Inexpert-trifler/Wispr-Flow`
- **Fork**: `ShrutiNOVA/Wispr-Flow`
- **Team Roles**:
  - **Shruti** — Integration Owner, Shared Platform, Doctor Dashboard & Packaging
  - **Saransh** — Patient Intake Experience, Multilingual Voice & Consent
  - **Lakshya** — Backend Services, Database & FastAPI Infrastructure

---

## 🎬 Demo Video Script (< 3 Minutes)

### [0:00 - 0:30] Introduction & Problem
- **Visual**: Busy hospital OPD waiting room with patients holding tokens.
- **Narrator**: "In Indian hospital OPDs, doctors have less than 3 minutes per patient. Crucial symptom details get lost, language barriers create friction, and paper records are omitted. Meet MediBrief AI."

### [0:30 - 1:15] Patient Voice Intake & Synthesis
- **Visual**: Patient scanning QR code / entering a freshly issued appointment token. Selecting Hindi language.
- **Narrator**: "Patients complete voice intake in their native language in the waiting room. The AI records symptoms, corrects inaccuracies, and parses synthetic lab reports, generating a structured clinical brief."

### [1:15 - 2:00] Urgent Symptom Triaging & Patient Consent
- **Visual**: Patient mentioning "chest pain". Urgent alert banner triggers. Patient acknowledges alert and explicitly grants consent to share brief.
- **Narrator**: "When critical symptoms like chest pain are mentioned, MediBrief AI flags an urgent alert. Before any data reaches the doctor, patient consent is explicitly required."

### [2:00 - 2:45] Doctor Queue, Provenance Badges & Verification
- **Visual**: Doctor logging into portal with staff code (`demo-staff-123`). Viewing auto-polling queue. Opening patient brief.
- **Narrator**: "The physician sees an urgent alert badge in the queue. In the detail view, clear badges distinguish patient-reported data from document-extracted values. The doctor amends values with rationale and verifies the brief in seconds."

### [2:45 - 3:00] Conclusion
- **Visual**: Verification confirmed timestamp displayed. Both patient and doctor portals synced.
- **Narrator**: "MediBrief AI — Transforming pre-consultation intake across India with voice AI, empirical data provenance, and clinical safety."

---

## 📋 Feature Matrix
| Capability | Status | Verification |
|---|---|---|
| Multilingual Voice Intake (4 Locales) | Complete | `kannada_accent.test.js` |
| Structured Brief Generation | Complete | `summary_documents.test.js` |
| Document upload and selectable PDF text extraction | Complete | `summary_documents.test.js` |
| Pre-Share Privacy & Consent Gate | Complete | `consent_safety.test.js` |
| Real-time Doctor Queue & Polling | Complete | `doctor_queue.test.js` |
| Provenance Badging & Clinical Amendments | Complete | `doctor_detail.test.js` |
| Full E2E Patient-to-Doctor Loop | Complete | `shared_integration.test.js` |
| Docker Compose Local Packaging | Complete | `smoke_verification.test.js` |
