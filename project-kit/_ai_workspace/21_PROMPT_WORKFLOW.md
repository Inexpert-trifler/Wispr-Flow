# 21 | Incremental AI prompt workflow
Version 1.1 / 28 November 2026. This replaces the earlier monolithic kickoff workflow. Product requirements, API v1, task IDs and ownership are preserved unless ratified changes are recorded.

## First session
1. All developers paste prompts/01_CONTEXT_LOCK.md only, after placing _ai_workspace in their local repo and providing the master and individual assignment PDFs if needed. Review context locks; no edits yet.
2. Paste your role's 02_ROLE_PLAN.md. Shruti audits B-00; Saransh and Lakshya prepare read-only plans. No coding before B-00 approval.
3. All three ratify scope, architecture and contract decisions; Shruti records actual base SHA and ownership. Shruti runs B-00 task prompts in sequence, then obtains human review and merges bootstrap. Share the merged SHA and approved contract. Others do not create competing scaffolds.
4. Each developer opens only their next unblocked task folder. A prompt is a single chat message; never concatenate the entire series or ask the agent to execute the folder automatically.

## Repeat for every task
- 01_PLAN.md: read-only context refresh, dependency check, exact files and test plan. Approve before edits. B-00 repeats/updates the role audit with team decisions.
- 02_IMPLEMENT.md: authorize the reviewed plan only; edit owned files and stop at diff summary. For testing or release tasks, perform only the stated non-destructive work. No commits.
- 03_VERIFY.md: execute targeted checks; report actual evidence, review diff, update local evidence logs. If a check fails, stay on this task, use REPAIR_CURRENT_TASK.md, and repeat verification. A fixture pass is not a live integration pass.
- 04_COMMIT_HANDOFF.md: only after human review and required checks pass, authorize staging, commit and push owned paths if appropriate. Report actual SHA/PR evidence; no automatic merge. H-07 is a human submission gate, not an automatic commit or submit.

## Dependency gates
B-00 must be approved and merged before feature coding. Frozen, labeled fixtures may allow frontend work before backend endpoints land; never claim real integration until tested. H-04 can integrate incremental S-01..04 and L-01..05 PRs before S-05/L-06 final verification; it does not wait for S-05 (which requires H-04). H-05 requires H-01..04, S-05 and L-06. P1 S-06/L-07 only after P0 green and explicit approval. H-06 material may be drafted earlier but actual demo/README claims require H-05 evidence; H-07 requires team signoff. If blocked, share handoff and switch only with explicit owner approval.

## Context across chats
Use prompts/RESUME_CONTEXT.md with the latest private handoff and merged SHA when switching chats or after context loss. Copy current Markdown from team snapshot, not stale PDF. The AI cannot see teammates' chats. Keep local docs ignored; share sanitized handoffs privately. Never claim DONE until approved merge and acceptance evidence. For H-07 record human submission confirmation separately.

## Folder guide
prompts/shruti_codex/, prompts/saransh_gemini/, prompts/lakshya_gemini/ contain numbered task folders with four separate prompts each. Individual assignment PDFs describe responsibilities and the exact prompt sequence. The small *_prompt.md files are launch guides, not bulk implementation instructions.
