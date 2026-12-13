---
name: write-adr
description: Use when a decision changes a boundary, data ownership, a dependency, a security property or a money rule.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# write-adr

## Inputs

- Decision context

## Steps

1. Copy `docs/templates/ADR-TEMPLATE.md` to `docs/adr/NNNN-<slug>.md` (next number).
2. Fill context, options, decision, consequences; set status `proposed`.
3. Add a row to `docs/architecture/DECISIONS.md` and `docs/adr/README.md`.
4. Link from the affected module doc in `docs/modules/`.

## Files touched

- `docs/adr/*`
- `docs/architecture/DECISIONS.md`

## Rules

- One decision per ADR; supersede, never edit an accepted ADR.

## Tests

- Links resolve.

## Done when

- [ ] ADR accepted by the architecture owner (Sumit).

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
