---
name: add-scheduled-job
description: Use to add a cron or repeatable job to a module (accruals, nightly verifiers, reminders).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-scheduled-job

## Inputs

- Module
- Job name
- Schedule
- Per-tenant or global

## Steps

1. `pnpm generate:cron-job --module=<key> --name=<job> --type=cron|repeatable` and follow `skills/cron-jobs`.
2. Iterate tenants and process each inside `withTenantDb()`; make the work idempotent per period (e.g. leave accrual per month).
3. Add a nightly verifier job for any denormalised total (balances, leave ledger) that recomputes and compares.
4. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/modules/<key>/cron/*`

## Rules

- Skip tenants where the module is disabled.
- A rerun for the same period must be a no-op.

## Tests

- Second run for the same period changes nothing.

## Done when

- [ ] Job listed in the module README with its schedule.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
