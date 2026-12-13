---
name: add-migration-step
description: Use to add a tenant-schema migration (additive, expand or contract) or a batched data backfill to a module.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-migration-step

## Inputs

- Module
- Change description
- Type: additive | expand | contract

## Steps

1. Create the next file `apps/api/src/modules/<key>/migrations/NNNN_<name>.sql` (see `skills/migrations`).
2. Write idempotent SQL (`IF NOT EXISTS`, guarded `DO $$` blocks); no application-level secrets or PII in SQL.
3. Data backfills: batch in a script or job, never one giant transaction; keep transactions short.
4. Destructive steps (drop/rewrite) only in a later release after an expand -> migrate -> contract sequence, with a verified backup (`run-migration-safely`).
5. Apply to one tenant first (`pnpm migrate:module <key>`), then all (`pnpm migrate:tenants`).

## Files touched

- `apps/api/src/modules/<key>/migrations/*`

## Rules

- Expand -> migrate -> contract across releases.
- Applied migrations are immutable.
- Triggers that enforce immutability (posted/locked rows) live in migrations.

## Tests

- Run the migration twice; row counts and constraints unchanged on the second run.

## Done when

- [ ] Migration applied to a staging tenant; rollback note written.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
