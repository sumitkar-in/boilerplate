---
name: add-tax-return-definition
description: Use to define a periodic tax return or register as data (boxes mapped to tax-line queries).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-tax-return-definition

## Inputs

- Return code
- Frequency
- Due rule
- Boxes

## Steps

1. Define boxes with filters over tx_lines (tax type, component, rate class, region, reverse charge, direction).
2. Add region breakdown if needed.
3. Add golden fixture of a period.

## Files touched

- `apps/api/src/modules/<module>/rules/<code>/returns/*`

## Rules

- Returns read tx_lines, then reconcile to ledgers.

## Tests

- Golden boxes match.

## Done when

- [ ] Return computes, reviews, files, amends.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
