---
name: add-statutory-component
description: Use to configure PF, ESI, PT (incl. custom slabs such as WBPT), LWF, gratuity, bonus, mediclaim, social security, pension, end-of-service or income-tax withholding through archetypes S1–S14 / W1–W4.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-statutory-component

## Inputs

- Archetype
- Parameters
- Effective dates
- Applicability (entity, location, category)

## Steps

1. Pick the archetype from docs/modules/PAYROLL.md §2–§3; clone a preset from §7 if one exists.
2. Fill parameters (rates, ceilings, slabs, periods, rounding).
3. For slab tables validate contiguity; for ceilings test exact boundary.
4. Add ≥ 10 golden payslips for the new component.

## Files touched

- `apps/api/src/modules/payroll/rules/presets/*` or a tenant clone

## Rules

- No statutory constants in code.
- Shipped presets immutable.

## Tests

- Golden payslips; boundary tests.

## Done when

- [ ] Component active from effective date; earlier runs unaffected.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
