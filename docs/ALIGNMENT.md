# Alignment: saas-starter -> boilerplate

The saas-starter (docs, 251 tasks, 50+ skills) was written for a different repository shape. This bundle rewrites its skills, guides and decisions to fit the boilerplate. Where they conflicted, **the boilerplate wins**.

| Topic | saas-starter | Boilerplate (used here) |
|---|---|---|
| Tenancy | one schema, tables prefixed `t{tenantId}_`, `TenantTableRegistry` | schema per tenant `tenant_<slug>`, `withTenantDb()` + `search_path` |
| Tenant DDL | `DdlGenerator`, snapshots, `defineTenantTable` | per-module SQL migrations, `pnpm migrate:module/tenants` |
| Repo layout | `apps/ libs/ features/ packs/ rules/` + Turborepo | `apps/{api,web,mobile,ai}`, `packages/{contracts,ui-common}`, modules in `apps/api/src/modules` |
| "Pack" | workspace package with manifest | NestJS module folder with `feature.json` (+ `<key>.meta.ts` for metadata) |
| Validation | Zod shared with OpenAPI/UI | class-validator DTOs + global `ValidationPipe` |
| Scaffolding CLI | `pnpm gen pack|model|crud|...` | `pnpm generate:module|entity|crud|frontend-module|cron-job|k6-scenario|grafana-dashboard` |
| Verify command | `pnpm verify`, `pnpm test:pkg` | `pnpm lint && pnpm build && pnpm --filter api test` |
| IDs / time | UUID v7, epoch-ms timestamps | UUID `defaultRandom()`, `timestamptz`, `date` for business dates |
| Permissions | `<pack>.<resource>.<action>` | `<module>:<resource>:<action>` in `@boilerplate/contracts` |
| Entitlements | plans, versions, usage meters | tenant feature keys + RBAC (plans/billing deferred) |
| Task system | `tasks/` with 251 task docs, `task:done` CLI | not used; use issues/PRs (`skills/write-task-pr`) |
| Events | transactional outbox | not present yet; add `core/events` with Accounting |
| Marketing leads | inside Marketing pack | CRM module owns leads/deals; Marketing (WhatsApp) later feeds CRM |

## What changed in the skills

- **26 boilerplate skills**: unchanged (authoritative). Six of them differed from the saas-starter copies (`cron-jobs`, `feature-flags`, `frontend-module`, `migrations`, `nestjs-module`, `tenant-data-access`); the boilerplate versions were kept.
- **25 skills rewritten** for the boilerplate (module scaffolding, tables, migrations, endpoints, permissions, events, adapters, jobs, UI, testing, ADRs, releases, audits).
- **26 skills remapped** (paths, commands, terms) with domain content kept: accounting/tax/payroll/lead/WhatsApp/asset skills.
- See `skills/README.md` for the full index with origin per skill.

## New conventions this bundle introduces (not yet in the boilerplate code)

1. `<key>.meta.ts` per module: `{ permissions, auditEvents, pii, retention, events, schedules }` (replaces the saas-starter manifest).
2. `index.ts` per module as the only import surface for other modules (+ ESLint zones).
3. `domain/` (pure code) and `rules/` (dated rule data) folders in jurisdiction-aware modules.
4. `core/{money,numbering,events,rules-runtime,workflow,adapters}` services, built when first needed.
5. `docs/{adr,best-practices,audits,templates}`.

Skills that mention a not-yet-existing building block (`core/events`, `core/money`, `core/numbering`) say so in their first step; create it first with `skills/add-feature`.

## Specs and tasks

`docs/modules/{ACCOUNTING,PAYROLL,TAX,MARKETING,ASSETS}.md` and `docs/architecture/MONEY.md` are now in the boilerplate and remain the functional specs; apply the mapping above when reading them. The saas-starter task documents (T-170..T-181 accounting, T-200..T-209 HRMS, T-210..T-220 payroll) are not in this repo; `docs/DELIVERY-PLAN.md` fixes their order.
