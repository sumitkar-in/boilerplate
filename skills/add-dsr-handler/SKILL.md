---
name: add-dsr-handler
description: Use to implement data-subject export/erasure for a module.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-dsr-handler

## Inputs

- Module

## Steps

1. Implement `dsr.export` and `dsr.erase`; respect retention floors and legal holds; write erasure ledger.

## Files touched

- `apps/api/src/modules/<module>/dsr.ts`

## Rules

- Anonymise when legal retention applies.

## Tests

- Export covers all declared PII.

## Done when

- [ ] DSR end-to-end test.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
