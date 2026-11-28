# Known files and ownership registry
Only the supplied screenshots/proposal and this documentation kit are known. No actual repository path has been verified. The following entries are planned, not claims that source files exist. B-00 replaces this map with inspected paths and owner confirmation.

| Path | Owner | Purpose | Status |
|---|---|---|---|
| README.md / docs/ | Shruti | public guide/contracts | planned |
| docker-compose.yml / .env.example / .gitignore | Shruti | packaging | planned |
| frontend/src/app/ / shared/ | Shruti | route/API/shared UI | planned |
| frontend/src/features/patient/ | Saransh | patient UI/voice | planned |
| frontend/src/features/doctor/ | Shruti | doctor UI | planned |
| backend/app/ / backend/tests/ | Lakshya | API/DB/engine/tests | planned |
| frontend/Dockerfile / nginx.conf / backend/Dockerfile | Shruti | container runtime | planned |
| backend/requirements.txt | Lakshya | pinned runtime deps | planned |
| tests/e2e/ | Shruti | system smoke | planned |
| _ai_workspace/ | all, private | coordination and prompts | kit generated |

For each discovered file: actual path, owner, responsibilities, exported symbols/endpoints, dependencies, test path, last verified SHA. New files must be mapped before cross-owner edits. No duplicate module/route creation.

## v1.1 kit files
21_PROMPT_WORKFLOW.md; prompts/01_CONTEXT_LOCK.md; prompts/RESUME_CONTEXT.md; prompts/REPAIR_CURRENT_TASK.md; prompts/{shruti_codex,saransh_gemini,lakshya_gemini}/ with role plans and numbered task directories. These are generated documentation, not application paths.
