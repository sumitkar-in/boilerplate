---
name: add-retention-rule
description: Use to declare retention per table/purpose.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-retention-rule

## Inputs

- Table
- Duration
- Action

## Steps

1. Declare in `<key>.meta.ts` (`retention`); dry-run purge report.

## Files touched

- <key>.meta.ts

## Rules

- Legal holds block purge.

## Tests

- Dry-run test.

## Done when

- [ ] Scheduled purge active.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
