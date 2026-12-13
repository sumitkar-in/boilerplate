---
name: git-commit-pr
description: Use when staging, committing, pushing and opening PRs for a task: deliberate staging, secret scan, Conventional Commits, PR template, CI follow-up.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# git-commit-pr

## Inputs

- Task ID
- Changed files

## Steps

1. `git status`; stage only files for this task (`git add -p`).
2. Run secret scan on staged content; never commit .env or keys.
3. Commit with Conventional Commits: `feat(scope): summary (T-xxx)`.
4. Push branch; open PR with `templates/PR-TEMPLATE.md`; link task and audit findings.
5. Watch CI; fix failures in new commits; never force-push shared branches.

## Files touched

- `.github/*`

## Rules

- Git actions only when the user/task authorises them.
- Protect unrelated work in the tree.

## Tests

- CI green.

## Done when

- [ ] PR approved by required code owners.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
