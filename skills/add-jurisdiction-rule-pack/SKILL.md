---
name: add-jurisdiction-rule-pack
description: Use to add or update a data-only rule pack (tax types, payroll statutory parameters, accounting profile, document rules, filings) for any jurisdiction without code changes.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-jurisdiction-rule-pack

## Inputs

- Opaque jurisdiction code
- Rule kinds
- Effective dates
- Adviser-verified parameters

## Steps

1. Create `apps/api/src/modules/<module>/rules/<code>/manifest.yaml` (RulePackManifest) with `requiresEngine` range.
2. Add rule-set files per kind with `effectiveFrom/To`; never edit a released version — add a new dated version.
3. Add golden fixtures (inputs → expected minor-unit outputs) covering every boundary.
4. Run the golden-fixture specs (`pnpm --filter api test -- rules`).
5. Record the adviser sign-off reference in `manifest.yaml`.

## Files touched

- `apps/api/src/modules/<module>/rules/<code>/*`

## Rules

- No code in rule packs; data only, validated by engine schemas.
- Values must cite their source in `notes` and be verified by a qualified adviser.
- Display names are translatable labels, not identifiers.

## Tests

- All fixtures pass; schema validation passes.

## Done when

- [ ] Module selectable per legal entity with effective date.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
