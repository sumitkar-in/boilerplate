---
name: add-pack
description: Use to scaffold a business module (crm, accounting, hrms, payroll, ...) on top of nestjs-module: feature key, permissions, migrations, events, PII metadata, web module.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-pack

## Inputs

- Module key (kebab-case)
- Feature key and label
- Tables (entity names + fields)
- Permissions
- Events emitted / consumed

## Steps

1. Read `skills/code-generation/SKILL.md`; show the spec (module, entities, fields, exact commands) and get a yes.
2. `pnpm generate:module --name=<key> --label="<Label>"` (registers the module in `app.module.ts`, creates `feature.json`, `migrations/0001_init.sql`).
3. For each table: `pnpm generate:entity --module=<key> --name=<entity>`; for plain CRUD use `pnpm generate:crud --model=<entity> --fields=...` instead.
4. Add the feature key to `packages/contracts/src/features.ts` and permissions (`<key>:<resource>:<action>`) to `packages/contracts/src/rbac.ts`; apply `@Permissions()` on routes (`add-permission`).
5. Create `domain/` (pure calculations, no Nest imports), `rules/` (dated data only, if the module is jurisdiction-aware) and `<key>.meta.ts` (permissions, auditEvents, pii, retention, events, schedules).
6. Frontend: `pnpm generate:frontend-module --name=<key> --platform=web`; pick a layout from the `page-view-*` skills.
7. Apply to a tenant: `pnpm tenant:create --slug=<tenant> --features=<key>` or `pnpm migrate:module <key>`.
8. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/modules/<key>/*`
- `apps/web/src/modules/<key>/*`
- `packages/contracts/src/{features,rbac}.ts`

## Rules

- Modules never import another module's internals; call its exported service or consume its events.
- All tenant data access through `withTenantDb()` inside the owning module's service.
- Table names are plain (no tenant prefix); each tenant has its own schema.
- New public/unauthenticated routes need explicit user sign-off.

## Tests

- Service spec with two tenants proving isolation (`write-isolation-test`).
- Migration applies cleanly twice (idempotent).

## Done when

- [ ] Module is off by default (`defaultEnabled: false`) and enables per tenant.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
