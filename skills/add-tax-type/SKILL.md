---
name: add-tax-type
description: Use to configure a tax, duty, levy, cess or withholding — either as a preset rule-pack entry or through the custom tax builder — including compounding order and return mapping.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-tax-type

## Inputs

- Archetype (A1–A6 or custom)
- Components
- Rates/slabs
- Base and compounding
- Rounding
- Ledgers
- Return boxes

## Steps

1. Pick the archetype from docs/modules/TAX.md §2 or use the custom builder fields (docs/modules/TAX.md §9.1).
2. Define components and rate classes with dates; product-code mapping.
3. Set compounding (`includedInBaseOf`) and verify the graph is acyclic.
4. Set rounding mode/level/increment (handle-money).
5. Map to ledgers and return boxes.
6. Add golden fixtures incl. inclusive pricing and reverse charge if applicable.

## Files touched

- `apps/api/src/modules/accounting/rules/presets/*` or custom tax via API

## Rules

- Never add tax columns to tables — use tx_lines.
- Presets are immutable; customise by cloning.

## Tests

- Golden fixtures; Σ tax lines = document tax.

## Done when

- [ ] Tax appears on documents, vouchers and returns.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
