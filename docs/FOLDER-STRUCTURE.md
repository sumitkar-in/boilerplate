# Folder structure (target, aligned to the boilerplate)

`[exists]` = already in the boilerplate. `[new]` = created when the module is built. Nothing here changes the existing top-level layout.

```text
boilerplate/
├── CLAUDE.md                          [exists]  working rules (merge CLAUDE.addendum.md into it)
├── apps/
│   ├── api/src/
│   │   ├── main.ts, worker.main.ts, app.module.ts, worker.module.ts   [exists]
│   │   ├── core/                      cross-cutting, never imports modules/
│   │   │   ├── auth, tenants, users, rbac, feature-flags, database,
│   │   │   │   config, logging, metrics, cache, redis, scheduling,
│   │   │   │   storage, common/ (audit-log, crud, filters, query)   [exists]
│   │   │   ├── money/                 [new]  Money type, rounding, allocate(), DTO validators  (rules M1-M20)
│   │   │   ├── numbering/             [new]  gapless series per document type + period
│   │   │   ├── events/                [new]  transactional outbox -> BullMQ, inbox dedupe
│   │   │   ├── finance-math/          [new, optional]  loan/deposit schedules
│   │   │   ├── workflow/              [new]  statuses, transitions, fractional rank (Tasks + CRM)
│   │   │   ├── rules-runtime/         [new]  loads + validates dated rule files
│   │   │   └── adapters/<port>/       [new]  ports + drivers (e-invoice, bank, mail, ...)
│   │   └── modules/                   one folder per business module
│   │       ├── employees, departments, tasks, notes, documents,
│   │       │   calendar, visitors, notifications, bpql, knowledge-bot [exists]
│   │       ├── crm/                   [new]
│   │       ├── accounting/            [new]  (tax lines + statements inside)
│   │       ├── people/                  [new]  leave, attendance, shifts, onboarding (extends employees/departments)
│   │       └── payroll/               [new]  salary structures, runs, payslips, statutory
│   ├── web/src/
│   │   ├── core/ (module-loader.ts, ...)          [exists]
│   │   └── modules/<key>/{api,components,hooks,pages,store,module.config.ts,routes.tsx}
│   ├── mobile/src/modules/<key>/      [exists]  e.g. attendance punch, approvals
│   └── ai/                            [exists]
├── packages/
│   ├── contracts/src/                 [exists]  features.ts, rbac.ts, module-config.ts, list-query.ts, api-types.ts
│   └── ui-common/                     [exists]  AdvancedDataTable + shared UI; money display/input [new]
├── scripts/
│   ├── generators/                    [exists]  generate-module|entity|crud|frontend-module|cron-job|k6|grafana
│   └── database/                      [exists]  migrate-core|module|tenants, create-tenant, enable_feature
├── skills/                            [exists]  agent skills (this bundle adds the rest)
├── docs/
│   ├── adr/                           [new]     numbered decision records
│   ├── architecture/                  DECISIONS.md, MONEY.md [new]; multi-tenant-modular-boilerplate-architecture.md [exists]
│   ├── best-practices/                [new]     engineering, data, money, security, testing, frontend, delivery
│   ├── modules/                       [exists]  one doc per module (add crm, accounting, people, payroll)
│   ├── templates/                     [new]     ADR, PR, task
│   ├── audits/                        [new]     outputs of code-audit / feature-audit
│   ├── runbook.md, local-setup.md, ...[exists]
├── tests/k6/                          [exists]  scenarios generated per module
├── infra/docker/                      [exists]  compose, nginx, prometheus, loki, grafana
└── .github/                           [exists]  ci.yml, codeql.yml, PR template
```

## Anatomy of a business module

```text
apps/api/src/modules/<key>/
├── <key>.module.ts                 registers controllers/services, exports the public service
├── <key>.controller.ts             @TenantModuleController('<key>'), @Permissions(...)         [generated]
├── <key>.service.ts                (tenant: TenantContext, ...) -> withTenantDb()              [generated]
├── <key>.meta.ts                   permissions, auditEvents, pii, retention, events, schedules [new convention]
├── index.ts                        public API (exported service + types only)                  [new convention]
├── feature.json                    { key, label, defaultEnabled: false }                       [generated]
├── dto/                            class-validator request/response DTOs
├── entities/                       Drizzle tables (plain names, UUID PK, timestamptz)
├── migrations/                     0001_init.sql, 0002_*.sql  (additive, idempotent)
├── domain/                         pure calculations: posting, tax, accrual, payroll formulas  [new convention]
├── rules/<code>/                   dated rule data (YAML/JSON) + fixtures, no code            [new convention]
├── events/                         versioned event types published/consumed                   [new convention]
├── jobs/                           BullMQ processors (imports, exports, runs)
├── cron/                           scheduled jobs (accruals, verifiers)
└── dsr.ts                          optional: privacy export/erase handler                      [new convention]
```

## The four modules

| Module | Feature key | Main entities (first pass) | Depends on |
|---|---|---|---|
| `crm` | `crm` | accounts, contacts, leads, deals, pipelines/stages, activities, notes | contacts link to Accounting parties (optional) |
| `accounting` | `accounting` | companies, fiscal years, chart of accounts, voucher types/series, vouchers + lines, tax lines, bank accounts/reconciliation, period locks | `core/money`, `core/numbering`, `core/events` |
| `people` | `people` | org units, employee identifiers/documents/history (extends `employees`), holidays, leave types/policies/ledger/requests, shifts, rosters, punches, attendance, onboarding, expenses | `employees`, `departments` |
| `payroll` | `payroll` | salary components, structures, revisions, runs, payslips, statutory components, declarations, loans/arrears, F&F settlements, payment files | `people`, `accounting` (journal) |

Frontend: one web module per feature key under `apps/web/src/modules/<key>/` with pages chosen from `skills/page-view-*` (kanban for CRM pipelines, table-list for registers, dashboard for statements, document-editor for vouchers/payslips).

## Build order (each step independently deployable behind its flag)

Phase detail, task order and confirmation gates: `docs/DELIVERY-PLAN.md`. Inside each phase: contracts -> migrations -> API module -> web module -> worker jobs.

1. Foundations: `core/money`, `core/numbering`, `core/events` (outbox), `core/rules-runtime`, `core/workflow`, ESLint module-boundary zones.
2. `crm` (self-contained): entities, pipeline kanban, activities and notes, lead -> customer conversion linked to the accounting party.
3. `accounting` (T-170..T-181): chart of accounts, voucher types/series, posting engine, period locks, day book, ledger, trial balance, bill-wise AR/AP, then tax lines, banking, statements.
4. `people` (T-200..T-209): extend employees/departments, holidays, leave, shifts, attendance, regularisation, self-service.
5. `payroll` (T-210..T-220): components + formula DSL, structures, run, statutory presets, TDS, payslips/payment files, loans/arrears, journal -> accounting.
6. Optional later: financing, assets, marketing/WhatsApp (feeds CRM).

## Naming and conventions

- Folder/key `kebab-case` (`people`); tables `snake_case` plural without prefixes (`vouchers`, `leave_requests`); permission `<module>:<resource>:<action>`; migrations `NNNN_<verb>_<noun>.sql`.
- Money: `bigint` minor units + `char(3)` currency; dates: `date`; timestamps: `timestamptz`.
- Events: `<module>.<entity>.<verb>` (`payroll.run.approved`).
