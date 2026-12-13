---
name: add-domain-event
description: Use to add a cross-module domain event (publisher + listener) so modules integrate without importing each other.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-domain-event

## Inputs

- Event type (`<entity>.<verb>`)
- Publisher module
- Consumer modules
- Payload (ids only)

## Steps

1. Until `apps/api/src/core/events/` (transactional outbox -> BullMQ) exists, create it first with `add-feature`; do not enqueue directly from business code.
2. Define the versioned event type and payload (ids only) next to the publisher in `events/`.
3. Publish inside the business transaction (outbox row), relay via the worker.
4. Consumers are idempotent (inbox dedupe by event id) and no-op when their module is disabled for the tenant.
5. Typical flows: payroll.run.approved -> accounting journal; crm.deal.won -> accounting invoice; employee.joined -> payroll/leave setup.
6. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/core/events/*`
- `apps/api/src/modules/<key>/events/*`

## Rules

- Payloads carry ids, not PII or amounts needing recomputation.
- Never call another module's repository; use its exported service or events.

## Tests

- Replaying the same event produces no duplicate effect.

## Done when

- [ ] Publisher and consumer both covered by specs.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
