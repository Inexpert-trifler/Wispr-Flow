# MediBrief AI | Documentation index
Version 1.1 / 28 November 2026 / proposed implementation baseline

This workspace is a planning handoff, not an implemented repository. The product concept and Round 2 requirements come from the supplied proposal and screenshots. Technical choices, task ownership and scope below are proposed for team ratification; no code or clinical validation has been inspected. Deadline: 30 November 2026, 11:59 PM IST (timezone assumed from team context). Submit only once after validation; failed link/deck checks may return submission to draft, but do not rely on build-failure resubmission.

## Read order and authority
- 01_PRODUCT_CONTEXT.md, 02_PRD.md, 03_APPROVED_SCOPE.md: intent, outcomes, scope. Proposed baseline until team accepts D-001–D-006.
- 04_USER_FLOWS.md, 05_TECH_REQUIREMENTS.md, 06_ARCHITECTURE.md, 07_DATA_MODELS.md, 08_API_CONTRACTS.md: binding proposed implementation interfaces after ratification.
- 09_AI_CODING_RULES.md, 10_GIT_WORKFLOW.md, 11_CURRENT_STATUS.md, 12_NEXT_TASKS.md, 13_AI_TASK_STATES.md: team execution.
- 14_BUILD_LOGS.md, 15_DECISIONS.md, 16_KNOWN_FILES.md, 17_CHANGELOG.md, 18_RISK_REGISTER.md, 19_FIELD_RESEARCH.md, 20_RELEASE_CHECKLIST.md: evidence and release.
- assignments/: individual work orders; prompts/: AI onboarding and task prompts. Root README.md is a starter public README, not proof of implementation.

## Conflict resolution
Safety and hackathon constraints override convenience. Approved decision log and agreed contracts override individual assignment text. Code is evidence of implementation, not authority to change requirements. If docs conflict, record a BLOCKED task and ask the integration owner; never invent a route, field, test result or completion status. A shared change requires a decision ID and reviewer before implementation.

## Usage
Shruti distributes the identical versioned ZIP privately and opens a coordination issue or shared private board. Every developer copies _ai_workspace into the local checkout, keeps it out of public commits and records task updates in PR descriptions / shared board. PDFs are immutable snapshots; Markdown is the working source. Update local Markdown from the latest team snapshot before each task. Keep the canonical contract and actual run instructions in tracked public files. Do not treat a PDF alone as live repo context.

## Version 1.1 execution update
Read 21_PROMPT_WORKFLOW.md before using any prompt. Start with prompts/01_CONTEXT_LOCK.md, then your role-specific 02_ROLE_PLAN.md. Execute each task in four separate approved turns. API v1 is unchanged; this is a documentation-only update.
