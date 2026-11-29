# MediBrief AI - System Architecture & Ownership Registry

## Logical Architecture
```text
Patient Browser / Doctor Browser (Same Origin Port 3000)
                  |
           Nginx + React SPA
                  | /api/v1 (Proxy to :8000)
            FastAPI Service (Backend :8000)
   auth/session | intake | document | review
                  |
           SQLite + Private File Storage
```

## Domain Ownership Boundaries

| Component / Path | Owner | Primary Responsibilities |
|---|---|---|
| `docs/`, `docker-compose.yml`, `.env.example`, `.gitignore` | **Shruti (Codex)** | System packaging, architecture, tracked contracts, release docs |
| `frontend/src/app/` | **Shruti (Codex)** | Application routes, shared layout, main navigation |
| `frontend/src/shared/api/`, `frontend/src/shared/ui/` | **Shruti (Codex)** | Shared API client, TypeScript contracts, design tokens & UI components |
| `frontend/src/features/doctor/` | **Shruti (Codex)** | Doctor Queue, Brief Review, Clinical Amendments, Verification |
| `frontend/src/features/patient/` | **Saransh (Gemini)** | Patient Onboarding, Voice Intake, Document Upload, Consent & Share |
| `backend/app/`, `backend/tests/` | **Lakshya (Gemini)** | FastAPI endpoints, SQLite database, session auth, validation & rules engine |
| `tests/e2e/` | **Shruti (Codex)** | End-to-end integration and release smoke tests |

---

## Technical Stack
- **Frontend SPA**: React 18, Vite, TypeScript, Vanilla CSS design tokens.
- **Backend API**: Python FastAPI, Uvicorn, SQLite, Pydantic.
- **Reverse Proxy & Packaging**: Nginx, Docker Compose.
- **Client Voice**: Web Speech API (`SpeechRecognition` & `SpeechSynthesis`).
