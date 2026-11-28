# System architecture
## Logical diagram
```text
Patient browser / Doctor browser (same origin :3000)
                  |
           Nginx + React SPA
                  | /api/v1
            FastAPI service
   auth/session | intake | document | review
                  |
           SQLite + private uploads
                  |
      optional AI provider adapter (off by default)
Browser speech STT/TTS is a separate client-side adapter.
```

## Ownership boundaries
Saransh (Gemini): frontend patient experience, voice adapter and accessibility. Lakshya (Gemini): backend intake engine, persistence, auth, documents, API and tests. Shruti (Codex): initial scaffold, shared API client/types, doctor frontend, integration, deployment, release. No one edits another owner's files without explicit approval. Backend implements contract; frontend consumes it; contract changes require joint sign-off. No direct DB access by UI.

## Proposed repository tree
```text
medibrief-ai/
  README.md                    # Shruti, public run instructions
  .gitignore                   # Shruti
  .env.example                 # Shruti + Lakshya review
  docker-compose.yml            # Shruti
  docs/api-contract.md          # Shruti, all review
  docs/architecture.md          # Shruti
  frontend/
    package.json               # Shruti (dependency changes coordinated)
    Dockerfile                 # Shruti
    nginx.conf                 # Shruti
    src/
      app/                     # Shruti: routes, shared layout
      shared/api/              # Shruti: types, client
      shared/ui/               # Shruti: shared design tokens
      features/patient/        # Saransh: screens, voice, tests
      features/doctor/         # Shruti: dashboard, tests
  backend/
    Dockerfile                 # Shruti + Lakshya review
    requirements.txt           # Lakshya
    app/
      main.py                  # Lakshya
      config.py                # Lakshya
      schemas.py               # Lakshya
      auth/                    # Lakshya
      api/                     # Lakshya
      services/                # Lakshya
      db/                      # Lakshya
    tests/                     # Lakshya
  tests/e2e/                   # Shruti
  _ai_workspace/               # local-only coordination docs
```
Actual structure may differ after audit. Path ownership applies to agreed mapping in KNOWN_FILES; do not create duplicate scaffolds. Shruti creates bootstrap commit with routes, API types and skeleton; Lakshya does not own frontend; Saransh does not create a backend.

## Integration sequence
Staff issue token -> patient claim -> intake messages and fields -> draft revisions -> patient confirmation -> consented share -> doctor reads -> verification/amendment. Backend owns source provenance, authorization, revisions and state. UI polling is sufficient for Round 2; no sockets needed. Optional OCR/provider adapters produce proposals with evidence, never overwrite confirmed facts. Persistent volume across restart; explicit demo reset only.
