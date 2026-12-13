---
name: run-migration-safely
description: Operator runbook for applying module migrations to all tenant schemas with backup and a staging rehearsal.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# run-migration-safely

## Inputs

- Modules/migrations to apply
- Scope (one tenant, a batch, all)
- Failure policy

## Steps

1. Take and verify a backup (`docs/runbook.md`); announce a maintenance window if the migration locks tables.
2. Rehearse on staging: `pnpm migrate:core`, then `pnpm migrate:module <key>` on one tenant.
3. Review the SQL; confirm it is additive/idempotent (`add-migration-step`).
4. Production: `pnpm migrate:tenants`; watch per-tenant results; stop on first failure unless the policy says continue.
5. Verify with smoke queries; archive the output with the change ticket.

## Files touched

- `docs/runbook.md`

## Rules

- Never skip the backup in production.
- Never edit an applied migration.

## Tests

- Staging rehearsal first.

## Done when

- [ ] Report attached to the change ticket.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
