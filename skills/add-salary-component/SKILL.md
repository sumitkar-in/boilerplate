---
name: add-salary-component
description: Use to add a payroll earning/deduction/benefit component, including formula, tags, statutory flags, proration and rounding.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-salary-component

## Inputs

- Code
- Type
- Calc type
- Tags
- Rounding

## Steps

1. Define component with `depends_on`; formula in DSL (exact Rational).
2. Set tags for wage definitions and statutory flags.
3. Add golden payslip cases.

## Files touched

- HR settings / rule pack

## Rules

- Round only at component boundary with the component rule.

## Tests

- Cycle detection; golden payslips.

## Done when

- [ ] Appears on payslip in order.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
