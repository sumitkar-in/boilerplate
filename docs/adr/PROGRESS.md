# Progress report: CRM, Accounting, HRMS, Payroll

Status date: 2026-12-12. Branch: `main` (local, not pushed). Tracker of record: `plan.md`. Delivery rules: `docs/DELIVERY-PLAN.md`.

## 1. Summary

| Phase | Scope | Status |
|---|---|---|
| 0 Foundations | money lib, workflow, rules-runtime, events outbox/inbox, gapless numbering, money UI | Done |
| 1 CRM | 8 tables, API, web, CSV worker, k6, Grafana, docs | Done, enabled on the local `demo` tenant |
| 2 Accounting | T-170 to T-181 | Not started (shared UI components exist) |
| 3 HRMS | T-200 to T-209 | Not started |
| 4 Payroll | T-210 to T-220 | Not started |

Quality gate at this point: `pnpm lint` clean, `pnpm build` clean, API unit tests 39 suites / 279 tests pass, e2e 11 suites / 67 tests pass against Docker Postgres and Redis, `pnpm audit` clean at high severity (pre-commit hook).

## 2. Codebase analysis

Monorepo (pnpm). About 18.3k lines of API source, 24.6k lines of web and shared TypeScript.

- `apps/api` (NestJS 11 + Drizzle, schema-per-tenant Postgres, BullMQ worker): 11 feature modules (`bpql`, `calendar`, `crm`, `departments`, `documents`, `employees`, `knowledge-bot`, `notes`, `notifications`, `tasks`, `visitors`) and 16 core areas (`auth`, `cache`, `common`, `config`, `database`, `events`, `feature-flags`, `logging`, `metrics`, `money`, `numbering`, `rbac`, `redis`, `rules-runtime`, `scheduling`, `storage`, `tenants`, `users`, `workflow`).
- `apps/web` (React + react-router): 10 lazy-loaded modules gated by tenant feature keys through `core/module-loader.ts`. `apps/mobile` has `employees`, `notes`, `visitors`.
- `packages/contracts`: feature keys, RBAC defaults, list envelope, money format and currency exponents, CRM contract. `packages/ui-common`: 21 base components plus domain folders `accounting` (14), `crm` (9), `hrms` (11), `payroll` (10), `layout`; Storybook configured in `apps/web`.
- Data: `drizzle/core` (8 migrations), `drizzle/tenant` (baseline plus `0002_events_and_numbering`), per-module `migrations/` (CRM has `0001_init.sql`).
- Tests: 39 unit specs, 11 e2e specs (`apps/api/test`), 12 k6 scenarios (`tests/k6/scenarios`), 3 Grafana dashboards (`api-overview`, `crm`, `visitors`).
- Docs: 89 files in `docs/adr`, 13 in `docs/modules`, plus architecture, best-practices, compliance, runbook. 78 skills in `skills/`.

### Enforced boundaries (ESLint, `apps/api/eslint.config.mjs`)
- `core/` may not import `modules/`.
- `crm`, `accounting`, `hrms`, `payroll` may import other modules only through their `index.ts`.
- Money-named identifiers (amount, price, total, tax, fee, balance, gross, net, salary, wage, cost) may not be typed `number` in `core/money` and the four business modules.
- `sql-conformance.spec.ts` rejects float and money column types in migrations and requires `bigint` plus a currency column on business-module money columns.

## 3. Phase 0: what exists

- `core/money`: `Money` (bigint minor units), `Rational`/`Rate`, 8 rounding modes, exact allocation, proration, FX across currency exponents, locale parse and format, wire format `{minor: string, currency}`, `@IsMoneyMinor` and `@IsCurrencyCode` validators. 100% coverage threshold in `apps/api/package.json`.
- `core/workflow`: `defineWorkflow`/`assertTransition`, base-62 fractional `rankBetween` for ordered cards.
- `core/rules-runtime`: dated, versioned rule sets with a `verified` flag (presets stay planning defaults until verified).
- `core/events`: `EventsService.publish(tx, event)` writes the outbox in the caller's transaction; worker-only relay drains each tenant every 30 s with `FOR UPDATE SKIP LOCKED`, per-handler inbox dedupe, backoff 5 s doubling to 30 min, dead after 8 attempts, handlers skipped for disabled features. Names follow `<module>.<entity>.<verb>`.
- `core/numbering`: `NumberingService.next(tx, series, period, opts)` locks the series row; gapless if documents are cancelled, not deleted.
- Tables `event_outbox`, `event_inbox`, `number_series` added to every tenant schema.

## 4. Phase 1: CRM

Backend `apps/api/src/modules/crm/`, feature key `crm` (off by default), `docs/modules/crm.md`.
- Tables: `crm_accounts`, `crm_contacts`, `crm_pipelines`, `crm_stages`, `crm_leads`, `crm_deals`, `crm_activities`, `crm_notes`. Deal amount is `amount_minor bigint` plus `currency char(3)`, ordered in a stage by a fractional `rank`.
- API: CRUD for all eight, `POST leads/:id/convert` (one transaction: account, optional contact and deal, lead marked converted, `crm.lead.converted` outbox row with ids only), `GET pipelines/:id/board`, `POST deals/:id/move`, `crm/csv/*` (queued, processed only in the worker).
- Rules: lead and deal status workflows, status derived from stage flags, writes audited by the global interceptor, PII listed in `crm.meta.ts`, public facade `CrmService.linkAccountingParty`.
- Web `apps/web/src/modules/crm/`: tabs Pipeline (kanban with drag move and New deal), Deals, Leads (with convert dialog), Accounts, Contacts, Setup (pipelines and stages). Lists use `AdvancedDataTable` with server-side search, filter, sort, paging. Row actions open a notes and activities drawer. Lists have CSV import and export through the worker. Strings go through `useTranslation()`.
- Tests: 16 e2e in `crm.e2e-spec.ts` (CRUD, validation, money strings, rank order, workflow, atomic conversion and rollback, outbox payload has no PII, feature gating), 3 in `crm-csv.e2e-spec.ts` (import errors, formula-injection escaping, BOM). k6: `account`, `contact`, `lead`, `pipeline`. Grafana: `crm.json`.

### Deployed locally
`feature_flags` row `crm` enabled for tenant `demo`; `pnpm migrate:module crm` created the 8 tables in `tenant_demo`. The API runs under `nest start --watch`, so it has the latest code.

## 5. Fixes made along the way

- `ListQueryDto.filters`: `@Transform` ran after `@Type`, so parsed filters were plain objects and `forbidNonWhitelisted` returned 400 on every filtered list request in every module. Fixed in `list-query.dto.ts`, test `list-filters-parse.spec.ts`.
- Web nav went empty when any module failed to import (`Promise.all`). Now `Promise.allSettled` with a console error naming the module.
- Vite prebundled `@boilerplate/ui-common` and served a stale copy, which broke the CRM import. `ui-common` is now served from source.
- `scripts/` cleaned: legacy `old/` removed, `debug/` pruned to one script per area, `scripts/README.md` added.
- `apps/api/tsconfig.build.tsbuildinfo` untracked (already ignored).

## 6. Findings and risks

1. **Stored roles: fixed.** Core migration `0009_crm_role_permissions.sql` adds the CRM permissions to the system roles of existing tenants (additive, idempotent, applied locally). New tenants already get them from `DEFAULT_ROLE_PERMISSIONS`. Every future module needs the same kind of migration.
2. **ADR numbering collisions: fixed.** The saas-starter originals that clashed with the boilerplate-adapted series now live at `0065` to `0088`; see the end of `docs/adr/README.md`.
3. **Two plan files.** `docs/PLAN.md` (original spec, 941 lines) and root `plan.md` (status tracker). Keep `plan.md` as the tracker and link it from `docs/PLAN.md`.
4. **Tasks T-170 to T-220 are not in the repo.** The saas-starter `tasks/` docs were never copied, so Phases 2 to 4 have an ordering but no per-task detail. The Accounting spec must be confirmed against `docs/modules/ACCOUNTING.md`, `TAX.md`, `PAYROLL.md` before coding.
5. **Statutory and tax values are unverified.** Presets are planning defaults until an adviser signs off. The rules runtime carries the `verified` flag; nothing should post to real ledgers or pay out until it is true.
6. **Missing web tests.** CRM web has no component or Playwright tests; only the API is tested. The `scripts/debug` Playwright scripts need a running stack and are manual.
7. **Mobile.** No CRM, Accounting, HRMS or Payroll module exists in `apps/mobile`.
8. **Cross-module link not yet exercised.** `crm.lead.converted` has no consumer. The accounting consumer lands in Phase 2, then `accounting_party_id` gets filled.
9. **Commits are local.** `main` is not pushed and has an unrelated-history merge commit joining the original `main` root with the feature branch. Review before pushing.

## 7. Next steps

1. Phase 2 Accounting: show module list, schema and generator commands, wait for confirmation, then T-170 to T-181 in order (chart of accounts, voucher types and series, posting engine, period locks, day book, ledger, trial balance, bill-wise, GST/tax lines, banking, statements). It consumes `core/money`, `core/numbering`, `core/events` and `core/workflow`.
2. Phase 3 HRMS: extend `employees` and `departments` (identifiers, documents, employment history, org structure), then holidays, leave, shifts, attendance, regularisation, self-service.
3. Phase 4 Payroll: salary components with a formula DSL, structures, runs, statutory presets, TDS, payslips, loans; post the payroll journal to Accounting by event (T-220).
4. Add CRM web tests and a mobile decision per module.
