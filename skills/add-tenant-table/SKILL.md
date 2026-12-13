---
name: add-tenant-table
description: Use to add a table to a module's tenant schema: Drizzle entity, SQL migration, audit columns, indexes, PII and money columns.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-tenant-table

## Inputs

- Module
- Entity name
- Columns (types, nullability, PII, money)
- Filter/sort columns for list endpoints

## Steps

1. `pnpm generate:entity --module=<key> --name=<entity>` (never hand-write the entity or the CREATE TABLE).
2. Edit the generated entity only for custom columns: UUID PK `defaultRandom()`, `created_at`/`updated_at` `timestamptz`, optional `deleted_at` with a partial unique index `WHERE deleted_at IS NULL`.
3. Money columns: `bigint` minor units + `char(3)` currency. Business dates: `date`. Never `numeric`/`float` for money.
4. Index every foreign key and every list filter/sort column; add the next numbered file in `migrations/` (`NNNN_<name>.sql`, additive, idempotent: `IF NOT EXISTS`).
5. Flag PII columns in `<key>.meta.ts` (`add-pii-field`).
6. Apply: `pnpm migrate:module <key>`; check the plan with `skills/db-schema-and-query-optimization`.

## Files touched

- `apps/api/src/modules/<key>/entities/*`
- `apps/api/src/modules/<key>/migrations/*.sql`

## Rules

- Never hand-write DDL a generator can produce.
- Never join across tenant schemas.
- Never edit an applied migration; add a new one.

## Tests

- Migration runs twice on a fresh tenant schema without error.

## Done when

- [ ] Entity, migration and indexes exist; list queries use an index.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
