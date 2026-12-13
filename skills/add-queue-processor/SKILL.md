---
name: add-queue-processor
description: Use to add a BullMQ processor that runs in the worker (imports, exports, long jobs, retries).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-queue-processor

## Inputs

- Module
- Job name
- Payload (ids only)
- Retry policy

## Steps

1. Cron/repeatable job: `pnpm generate:cron-job --module=<key> --name=<job> --type=cron|repeatable` (see `skills/cron-jobs`). Ad-hoc job: add a processor in `jobs/` and register it in `worker.module.ts`.
2. Payload carries ids and the tenant slug only (no PII); validate it with a class-validator DTO.
3. Rebuild `TenantContext` from the payload inside the processor; never trust request-scoped state from enqueue time.
4. Re-check the tenant's feature flag before doing work; set a deterministic `jobId` for dedupe.
5. Bulk CSV import/export lives here, never in the API process.
6. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/modules/<key>/jobs/*`
- `apps/api/src/worker.module.ts`

## Rules

- Processors are idempotent per period/id.
- Skip tenants that are disabled for the module.

## Tests

- Running the processor twice produces the same result.

## Done when

- [ ] Processor registered in the worker and visible in metrics.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
