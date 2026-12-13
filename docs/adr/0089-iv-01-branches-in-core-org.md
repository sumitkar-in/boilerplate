# ADR 0089 — IV-01: Branches live in `core/org`, not in a feature module

- Status: accepted (2026-12-12: the owner approved the recommended decisions, including this table spec)
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Inventory warehouses belong to branches, and HRMS (work location) and Accounting (branch dimension, ADR 0091) will reference them too. The inventory plan proposed a small always-on `org` module owning a `branches` table.

Reading the module system shows "always on" is not a thing it supports:
- `scripts/database/migrate-module.js` applies a module's migrations only to tenants with an enabled `feature_flags` row for it.
- `defaultEnabled` in `feature.json` is informational: `create-tenant.js` enables only the features named with `--features`, and nothing enforces it on existing tenants.
- A module's tables therefore do not exist in tenants that have not enabled it, and every business module that needs branches would have to require another feature to be switched on.

## Options considered

1. **A feature-gated `org` module** (as planned). Branches exist only where `org` is enabled; inventory and HRMS must declare it as a prerequisite and enablement must be ordered. Rejected: easy to forget, and a half-enabled tenant gets 404s.
2. **`branches` inside `inventory`.** Rejected: HRMS would depend on a business module.
3. **Core tenant table plus a core service** (`apps/api/src/core/org`), like `event_outbox` and `number_series`. The table is created in every tenant schema by a core tenant migration, the service is exported from core, RBAC is `org:branches:*`.

## Decision

Option 3. `branches` is added to every tenant schema through `drizzle/tenant/0003_*.sql` and `tenant-schema.ts`, with `BranchesService` in `apps/api/src/core/org/`. Modules reference a branch by id and validate it through that service; no module imports another module's internals (CLAUDE.md: cross-cutting code lives in `core/`). There is no feature key for it. Permissions are `org:branches:read|create|update|delete` (admins manage, everyone reads), already in `packages/contracts/src/org.ts` and in core migration `0011`.

## Consequences for the affected modules

- A new table in every tenant schema (`drizzle/tenant/0003_branches.sql`): existing tenants need `pnpm migrate:tenants`. Branches are deactivated, never deleted, because other modules reference them by id with no foreign key. The code is fixed after creation.
- Inventory, HRMS and Accounting can rely on branches existing for every tenant, with no enablement ordering.
- Branch CRUD is a core controller (`/org/branches`, no feature gate, permissions `org:branches:*`) on the shared `TenantCrudService`. Other modules inject `BranchesService` (global) and call `assertUsable(db, ids)` inside their own transaction.
- Branch-scoped user access stays a later task.

## Links

[docs/modules/inventory-module.md](../modules/inventory-module.md), [ADR 0090](0090-iv-02-accounting-inventory-link.md), [ADR 0091](0091-iv-03-branch-dimension-on-vouchers.md)
