# Git workflow and coordination
## Setup and branches
Shruti audits existing repo first, records base SHA, ratifies contract with all three, adds shared scaffold and initial .gitignore, pushes bootstrap PR to main. If empty, create baseline; never reinitialize an existing repo. Protect main if possible; no direct commits after bootstrap. All developers pull same approved main. Branches feat/saransh-patient, feat/lakshya-backend, feat/shruti-doctor-integration; use short task branches if needed. Each developer uses their own Git identity and local checkout. Only Shruti merges after review and tests.

## Daily workflow
```bash
git switch main
git pull --ff-only origin main
git switch -c feat/saransh-patient  # example; use own branch once
# implement assigned task, run tests, inspect diff
git status --short
git diff
git add frontend/src/features/patient  # example: stage owned paths only
git diff --cached
git commit -m "feat(patient): implement intake controls [S-02]"
git push -u origin feat/saransh-patient
```
Open PR against main. Before further work, sync via git fetch origin and git merge origin/main on feature branch (after committing/stashing own work); do not force push. Resolve conflicts only in owned paths; ask owner for shared conflicts. PR reviewers: Lakshya reviews Saransh API usage; Saransh reviews Shruti UI; Shruti reviews Lakshya API/security and all merges. Contract changes require all three. PR bodies include acceptance, tests, screenshots, blockers and next handoff.

## Merge order
1. B-00 bootstrap (Shruti) -> main; all pull. 2. L-01/02 auth + schemas -> main, then L-03/04/05 intake/share/doc/review (can be incremental). Patient and doctor develop against versioned fixtures concurrently, not invented APIs. 3. S-01..05 patient and H-02..04 doctor PRs can merge when their dependencies and integration tests pass. 4. H-05..07 final integration, compose, review and submission. Every merged PR triggers fresh sync; freeze new features before release testing.

## Temporary docs hygiene
Recommended: keep _ai_workspace/ ignored from day one, share identical ZIP privately, synchronize decisions/task status via private team channel or PR/issue evidence; do not rely on local notes syncing automatically. Root README.md, docs/api-contract.md, docs/architecture.md, source, lockfiles, .env.example and Compose MUST remain tracked. If team prefers tracked internal docs, use a separate private coordination repo, never public commit then delete. Adding .gitignore does not untrack existing files or remove history. If already tracked, after private archive and review, git rm -r --cached _ai_workspace and commit the removal; it remains in prior history. Secret exposure requires revoke/rotate, not merely ignore. No history rewriting without team coordination.

## Incremental integration clarification
H-04 integrates available S-01..04 and L-01..05 PRs; it must not wait for S-05/L-06 final cross-role evidence. Complete S-05/L-06 after the integrated path is ready, then H-05. Git actions are a distinct prompt after verification and human review.
