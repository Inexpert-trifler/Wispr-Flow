# MediBrief AI
Voice-first pre-consultation intake prototype for Indian outpatient settings. Synthetic demo only; not a medical device or diagnostic tool. Patients provide symptoms and history before a visit, confirm their brief, and explicitly share it with a doctor for review.

> PLANNING TEMPLATE: implementation and commands are not yet verified. Replace this notice with accurate status after integration. Do not claim features are implemented until tested.

## Planned local setup
Prerequisites: Docker with Compose. After implementation, clone the team repository, run `docker compose up --build` from root, then visit http://localhost:3000. The required evaluation command is `docker compose up`. No `.env` or API key should be required for demo mode. `docker compose down` stops services. Document actual demo staff login method and synthetic token issuance after implementation. No real medical records.

## Planned environment
See `.env.example` for all actual variables, with optional provider settings empty by default. The demo uses rule-based intake and browser speech where supported. Voice may use remote browser services; text fallback is available when configured as planned. Never commit real secrets. Optional provider keys must remain server-side.

## Planned experience
Doctor issues a token; patient selects language, reports symptoms, reviews/corrects, confirms and consents to share. Doctor reviews source-linked brief and verifies. Browser speech support and clinical rules are not clinically validated. No diagnosis or prescribing. Attachment-only versus OCR status must be accurately stated in final README.

## Architecture and tests
Proposed React/TypeScript/Vite + FastAPI/SQLite + Nginx/Compose. See tracked `docs/api-contract.md` and `docs/architecture.md` once ratified. Document actual test commands, demo limitations, supported locales, Docker verification and release SHA here. See final release materials for pitch/demo URLs after verified.

## Contributors
Saransh: patient/voice experience. Lakshya: backend/intake/security. Shruti: platform, doctor interface, integration/release. Work split proposed pending team agreement.
