# Delivery plan: CRM, Accounting, People, Payroll

Phase order is fixed: **CRM -> Accounting -> People -> Payroll**. Task IDs (T-nnn) come from the saas-starter task set; they are an ordering reference only. Functional detail lives in `docs/modules/{ACCOUNTING,PAYROLL,TAX,MARKETING}.md` and `docs/architecture/MONEY.md`. Apply `docs/ALIGNMENT.md`: schema-per-tenant via `withTenantDb()`, never `t{tenantId}_` prefixed tables.

## Rules for every phase

1. **Spec first, code second.** Before writing code for a phase, show: module list, schema (tables, columns, money/PII flags), and the exact generator commands. Wait for explicit confirmation of that phase (`skills/code-generation`).
2. **Layer order inside a phase:** `@boilerplate/contracts` (feature key, roles, permissions) -> migrations -> API module -> web module (`module.config.ts`) -> worker jobs.
3. **Generators for everything they cover** (`generate:module|entity|crud|frontend-module|cron-job|k6-scenario|grafana-dashboard`); hand-write only `domain/`, `rules/`, `events/` and custom endpoints.
4. **One task = one PR**, independently deployable, behind the module feature key (`defaultEnabled: false`) plus a release flag for risky paths. Each PR ships unit tests for pure calculations (posting, payroll, tax), updated `docs/modules/<key>.md`, and passes `pnpm lint && pnpm build && pnpm --filter api test`.
5. **Money:** integer minor units via the single `core/money` lib, no floats (`skills/handle-money`). **Rates:** dated, versioned rule data, never constants; presets are planning defaults to be verified by an adviser.
6. **Cross-module links** only through domain events or the target module's `index.ts` service. No deep imports.
7. **Security:** DTO on every write, audit events on money/payroll changes, PII flagged (`skills/add-pii-field`), CSV import/export only in the BullMQ worker, `AdvancedDataTable` for lists, `useTranslation()` for strings.
8. **Observability:** k6 scenario and Grafana dashboard generated per module before its flag is enabled.

## Phase 0: foundations (before CRM)

`core/money`, `core/numbering`, `core/events` (outbox), `core/rules-runtime`, ESLint module-boundary zones, `core/workflow` (stage ranking for CRM kanban). Skills: `add-feature`, `add-lib`.

## Phase 1: CRM (`crm`)

| Step | Scope | Skill / generator |
|---|---|---|
| 1 | Contracts + migration: accounts, contacts, leads, deals, pipelines, stages | `add-pack`, `generate:module`, `generate:crud` |
| 2 | Pipeline kanban (stage move, rank) | `page-view-kanban`, `add-lead-pipeline` |
| 3 | List pages for leads/contacts/accounts/deals | `page-view-table-list` |
| 4 | Activities and notes | `generate:crud` |
| 5 | Lead-to-customer conversion; links to the accounting party via `accounting` public service/event | `add-domain-event` |
| 6 | CSV import/export (worker), k6, Grafana | `add-queue-processor`, `generate:k6-scenario`, `generate:grafana-dashboard` |

## Phase 2: Accounting (`accounting`), tasks T-170 to T-181, in order

Chart of accounts -> voucher types and series -> append-only posting engine -> period locks -> day book -> ledger -> trial balance -> bill-wise receivables/payables with ageing -> GST/tax lines -> banking and reconciliation -> financial statements. Map one PR per task ID in the order T-170..T-181; if a task doc is not at hand, confirm the mapping with the owner before starting. Skills: `post-voucher`, `add-tax-type`, `add-accounting-profile`, `add-jurisdiction-rule-pack`, `handle-money`.

## Phase 3: People (`people`), tasks T-200 to T-209, in order

Extend `employees` and `departments` (identifiers, documents, employment history, org structure); do not duplicate them. Then holidays -> leave (policies, ledger, requests, approvals) -> shifts -> punches and attendance -> regularisation -> self-service profile. Reference module: `employees`. Mobile punch via `apps/mobile/src/modules/`.

## Phase 4: Payroll (`payroll`), tasks T-210 to T-220, in order

Salary components with formula DSL -> structures and revisions -> regular run -> statutory presets (PF, ESI, PT, LWF, gratuity, bonus) -> TDS -> payslips and payment files -> loans and arrears -> payroll journal into Accounting (T-220, via event). Skills: `add-salary-component`, `add-statutory-component`, `add-jurisdiction-rule-pack`, `handle-money`.

## Confirmation gates

Stop and wait for the user after presenting each phase spec (modules, schema, commands), and before starting the next phase. Approval of one phase does not cover another.
