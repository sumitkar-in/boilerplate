---
name: feature-audit
description: Use to compare one feature/module at a given branch revision against its task docs and acceptance criteria; sorts findings into implemented, gaps, legacy code, bugs and blockers.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# feature-audit

## Inputs

- Feature or module name
- Branch/commit
- Task IDs

## Steps

1. Stop if no task doc or roadmap exists for the feature.
2. For each AC, locate the test or code proving it; mark ✓, partial, missing.
3. List legacy paths superseded by the design (e.g. hard-coded tax columns).
4. Record bugs with reproduction and blockers with owner.

## Files touched

- `docs/audits/feature-<name>.md`

## Rules

- Read-only.
- Audit results never authorise changes by themselves.

## Tests

- Every AC has a status with evidence.

## Done when

- [ ] Report delivered.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
