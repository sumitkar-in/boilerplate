---
name: add-accounting-profile
description: Use to add a chart-of-accounts template, presentation profile (statement layouts) or document rules as data.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-accounting-profile

## Inputs

- COA model
- Statement layouts
- Calendar

## Steps

1. Define groups/ranges, system ledgers, report definitions (sections → selectors → sign rules).
2. Add golden company fixture rendering BS, P&L, cash flow.

## Files touched

- `apps/api/src/modules/<module>/rules/<code>/accounting/*`

## Rules

- No hard-coded group names in code.

## Tests

- Totals identical across profiles for same data.

## Done when

- [ ] Selectable at company creation.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
