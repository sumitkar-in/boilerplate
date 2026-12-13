---
name: write-isolation-test
description: Use to prove cross-tenant isolation for a table or endpoint beyond the generated specs.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# write-isolation-test

## Inputs

- Resource (service or endpoint)

## Steps

1. Provision two tenant schemas A and B (test helper around `tenant-provisioning.service.ts`).
2. Create a row in B; from A attempt read, update and delete by B's id; expect 404 (not 403) so existence does not leak.
3. Run concurrent mixed requests for A and B and assert no row crosses schemas.
4. Assert `search_path` is reset after each `withTenantDb()` call (no leakage on pooled connections).

## Files touched

- `apps/api/src/modules/<key>/*.spec.ts`
- `apps/api/test/isolation/*`

## Rules

- Tests use real Postgres (container), not mocks, for isolation.

## Tests

- Runs in CI.

## Done when

- [ ] Zero leakage across tenants.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
