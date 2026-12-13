# Plan detail: the full tracker before the 2026-12-12 rewrite

Kept verbatim so no item text is lost. The current plan is `plan.md` at the repo root; the IDs there (T-, R-, P-, B-, G-, H-, Y-, I-, INV-) point to the entries below.

# Plan: CRM, Accounting, People, Payroll

Status tracker for adding four tenant-gated modules to the boilerplate. Updated 2026-12-12 (T-173 done).

- Spec sources: `docs/modules/{ACCOUNTING,PAYROLL,TAX,MARKETING}.md`, `docs/architecture/MONEY.md`. The saas-starter `tasks/` folder is **not** in this repo.
- Phase order and per-PR rules: `docs/DELIVERY-PLAN.md`. Folder map: `docs/FOLDER-STRUCTURE.md`. Mapping from saas-starter: `docs/ALIGNMENT.md`.
- Gate on every PR: `pnpm lint && pnpm build && pnpm --filter api test`.

## Fixed constraints

1. Tenancy is schema-per-tenant via `withTenantDb()`. No `t{tenantId}_` prefixed tables.
2. People extends the existing `employees` and `departments` modules. No duplicates.
3. Money is integer minor units (`bigint` + `char(3)`) through one `core/money` lib. No floats.
4. Tax and statutory rates are dated, versioned rule data. Presets are planning defaults until an adviser verifies them.
5. Each module has its own feature key (`defaultEnabled: false`) and RBAC permissions in `@boilerplate/contracts`.
6. Cross-module links use domain events or the target module's public service (`index.ts`). No deep imports.
7. Every write has a class-validator DTO. Money and payroll changes emit audit events. PII fields are flagged.
8. CSV import/export runs only in the BullMQ worker. Lists use `AdvancedDataTable`. UI strings use `useTranslation()`.
9. Generators first (`generate:module|entity|crud|frontend-module|cron-job|k6-scenario|grafana-dashboard`). Hand-write only domain logic.
10. One task per PR, independently deployable, behind its flag, with unit tests on pure calculations.
11. Before each phase: show module list, schema and generator commands, then wait for confirmation. Approval of one phase does not cover the next.
12. Build order inside a phase: contracts, migrations, API, web (`module.config.ts`), worker jobs.

## Completed

### Repository and documentation
- [x] `old/` docs copied into `docs/` (no overwrite), old scripts into `scripts/old/` (since removed), then `old/` deleted. Not copied before deletion: `old/control`, `old/control copy`, `old/examples`, `old/README.md`.
- [x] Playbook merged into the repo, then `boilerplate-playbook/` deleted (now gitignored):
  - `skills/`: 51 rewritten or adapted skills added. The 26 original boilerplate skills kept as they were. `skills/README.md` is the index. The six requested skills are present: `post-voucher`, `add-salary-component`, `add-statutory-component`, `add-tax-type`, `add-lead-pipeline`, `handle-money`.
  - `docs/`: `ALIGNMENT.md`, `DELIVERY-PLAN.md`, `FOLDER-STRUCTURE.md`, 64 ADRs in `adr/` (these replaced the older saas-starter copies), `best-practices/`, `templates/`, `architecture/{DECISIONS,MONEY}.md`.
  - `CLAUDE.md`: "Business modules" section appended, including the per-phase confirmation rule.
- [x] `apps/api/tsconfig.build.tsbuildinfo` untracked (`*.tsbuildinfo` was already in `.gitignore`).

### Phase 0, PR 1: `core/money` (branch `feat/core-money`)
Location: `apps/api/src/core/money/` (`currencies.ts`, `errors.ts`, `rational.ts`, `money.ts`, `index.ts`, `money.spec.ts`).

- [x] `Money { minor: bigint; currency }`, `money()` (accepts bigint or minor-unit string), `add`, `sub`, `neg`, `abs`, `sum`, `compare`, `isZero`, `isNegative`.
- [x] Currency check on every binary operation (`CurrencyMismatchError`). ISO 4217 exponents for 44 currencies. Unknown codes are rejected, never assumed to have 2 decimals.
- [x] `Rational` (exact, normalised) and `Rate` (`fromBp`, `fromString("18.5%" | "0.185")`). Decimals never go through floats.
- [x] `mul` / `div` return an unrounded `MoneyRational`. `round(x, mode, increment?)` is the only way back to `Money`. There is no default mode. Modes: `HALF_UP`, `HALF_EVEN`, `HALF_DOWN`, `UP`, `DOWN`, `CEILING`, `FLOOR`, plus round-to-increment.
- [x] `allocate()` (largest remainder, ties go to larger weight then lower index) and `splitEven()`. Parts always sum exactly.
- [x] `prorate()`, `convert()` (FX across different currency exponents), `toMajorString()`, `format()` (Intl, display only), `parse()` (locale separators, rejects extra fractional digits unless a rounding mode is given).
- [x] 64-bit range guard (`MAX_DB_MINOR`, `AmountOutOfRangeError`).
- [x] 32 unit tests, including every rounding mode at 2.5 / 4.5 / -2.5 / -4.5, plus 1.49 and 1.51, and a seeded property loop for allocation. API suite: 243 tests passing (was 211). `pnpm lint` and `pnpm build` pass.
- [x] Coverage threshold added to `apps/api/package.json`: 100% statements, lines and functions for `./core/money/`. It is staged, not yet committed.
- Decision: no `fast-check` dependency (new dependencies need a `pnpm audit` pass). The property test uses a seeded random loop instead.

### Phase 0, remaining foundations that are done
- [x] Coverage threshold fixed: key is `./src/core/money/` (Jest resolves keys from `apps/api`, not from `rootDir`). It applies under `pnpm --filter api test:cov`; the plain `test` gate does not run coverage.
- [x] `core/workflow`: `rankBetween()` fractional ranks (base-62 strings, compare with plain string order or `COLLATE "C"`), `defineWorkflow`, `canTransition`, `assertTransition`, `allowedFrom`, `isTerminal`. Seeded property test with 400 random inserts.
- [x] `core/rules-runtime`: `RuleSet` over JSON rule files with `code`, `version`, inclusive `effectiveFrom`/`effectiveTo`, explicit `verified` flag. `resolve(code, asOf)` throws if none is effective, overlapping or duplicate versions are rejected, `unverified()` lists planning defaults, `loadRuleSet(dir)` reads `*.json`. JSON, no new dependency.
- [x] Money wire format: `toMoneyDto` / `fromMoneyDto` (amounts as `{ minor: string, currency }`; a test proves it survives `JSON.stringify`), `@IsMoneyMinor()` and `@IsCurrencyCode()` validators.
- [x] ISO 4217 exponents moved to `@boilerplate/contracts` (`CURRENCY_EXPONENTS`, `MoneyDto`) and UI-safe string helpers `minorToDecimal`, `decimalToMinor`, `formatMoney`, `isSupportedCurrency`. `core/money` now imports the table from contracts. Contracts must be rebuilt (`pnpm --filter @boilerplate/contracts build`) before lint sees new exports.
- [x] ESLint in `apps/api/eslint.config.mjs`: `core/` cannot import `modules/`; `crm`, `accounting`, `people` and `payroll` can import other modules only through `index.ts`; `number` is banned for money-named identifiers in `core/money` and those four modules (list envelopes elsewhere are untouched).
- [x] `sql-conformance.spec.ts` runs in the normal test gate: no `REAL`/`FLOAT`/`DOUBLE PRECISION`/`MONEY` columns in any migration, `*_minor` columns are `bigint`, business-module money columns are `bigint` with a `currency` column. Replaces a separate `lint:sql` script.
- API suite: 267 tests passing.

### Phase 0: events, numbering and money UI (tenant table spec approved through the advisor, as you asked)
- [x] `core/events`: `EventsService.publish(tx, event)` writes to `event_outbox` with the caller's transaction handle, so an event commits or rolls back with its data. Names must match `<module>.<entity>.<verb>`. Payloads carry ids only.
  - `EventRegistry`: modules register handlers in `onModuleInit` with a feature key. Handlers for a feature that is off are skipped; enabling a feature later does not replay earlier events.
  - `OutboxRelayService.drainTenant()`: claims rows in a short transaction (`FOR UPDATE SKIP LOCKED`, 2-minute lease, `attempts + 1`), then runs each handler in its own transaction together with its `event_inbox` row. Failures back off exponentially (5 s doubling to a 30-minute cap); after 8 attempts the row is `dead`. Time comes from the database clock.
  - Worker only (`EventsRelayModule`): a repeatable sweep every 30 s enqueues one drain job per active tenant (`jobId events-relay-<tenantId>`).
  - Handlers that call another module's service open their own connection, so only handlers that use the `tx` they are given are exactly-once; the others must be idempotent.
- [x] `core/numbering`: `NumberingService.next(tx, seriesKey, periodKey, options)` locks the series row with `FOR UPDATE` inside the caller's transaction; `period_key` is `NOT NULL DEFAULT ''`. Limits: gapless only if documents are cancelled, never deleted, and the caller decides what a period is.
- [x] Tables `event_outbox`, `event_inbox`, `number_series` in `drizzle/tenant/0002_events_and_numbering.sql` and `tenant-schema.ts`. The Dockerfile already copies `drizzle/`.
- [x] Verified against the real Postgres (docker, port 5433) in `test/events-numbering.e2e-spec.ts` (8 tests, run with `pnpm --filter api test:e2e`): events roll back with the transaction; three relays drain 12 events with each handled exactly once; retry and backoff, with an already-handled handler not re-run; dead after 8 attempts; handlers for a disabled feature skipped; 20 concurrent issuers get 1..20 with no gap or duplicate; a rolled-back number is reissued; periods are independent.
- [x] `ui-common/Money.tsx` (other agent's file, unchanged exports): `MoneyDisplay` and `MoneyInput` now take decimals from the currency exponent (`decimalsForCurrency`) when `decimals` is not passed. No floats there (BigInt and string math only).
- Unit suite: 277 tests; `pnpm --filter api lint`, `pnpm --filter api build`, `pnpm --filter web lint` and `pnpm --filter web build` pass.

## Pending

### Phase 0: foundations
All Phase 0 items are done; see "Phase 0, remaining foundations that are done" above. Nothing pending.

### Phase 1: CRM (`crm`, feature key `crm`). Done; deployed to the demo tenant locally.
- [x] PR 1: contracts (feature key, roles, `crm:<resource>:<action>` permissions) and module scaffold: `pnpm generate:module --name=crm --label="CRM"`.
- [x] PR 2: accounts and contacts. Account has a nullable `accounting_party_id`. Contact has `account_id` and PII flags.
- [x] PR 3: pipelines, stages and deals, with the kanban page (`page-view-kanban`). Deal amount is `amount_minor` bigint plus `currency`. Stages have `position`, `probability`, `isWon` and `isLost`. Deals have `stage_id` and `rank`.
- [x] PR 4: leads (owner, source, status, PII flags) and lead-to-customer conversion. Conversion creates the account and contact and publishes `crm.lead.converted`.
- [x] PR 5: activities and notes, attached to any entity by `entity_type` and `entity_id`.
- [x] PR 6: CSV import/export as a BullMQ processor in the worker, a k6 scenario per model and `pnpm generate:grafana-dashboard --module=crm`.
- [x] Open: confirm `generate:crud --module=crm` creates one table per model inside a single `crm` module before running all eight commands.
- [x] Link to the accounting party is completed in Phase 2 by an event consumer in `accounting`.

### Phase 2: Accounting (`accounting`), tasks T-170 to T-181 in order
Task documents are not in the repo; the T-number mapping below was proposed and the user started Phase 2 by running the generator. COA model: `group-tree` first. Order:
- [x] T-170 Chart of accounts (groups, ledgers, default chart, role grants, web tree page). Branch `feat/accounting-t170`.
- [x] T-171 Voucher types and series (period-scoped gapless numbering, default set, format lock, preview). Tables in `0002_voucher_types_series.sql`.
- [x] T-172 Append-only posting engine: `PostingService` as the single writer, idempotency key, balanced-at-commit and immutability enforced by database triggers (UPDATE, DELETE, TRUNCATE), one base currency per tenant locked after the first voucher, reversal vouchers (admin only), `accounting.voucher.posted|reversed` events, pure `domain/voucher.ts` with unit tests, e2e that bypasses the service to prove the database rules. Tables in `0003_vouchers.sql`.
- [x] T-173 Period locks: lock date on `ac_settings` (serialises with posting), database trigger plus service check, reopening needs a reason, append-only `ac_period_lock_log`, `accounting.period.locked|unlocked` events and audit, Periods tab with the base-currency setting. `0004_period_locks.sql`. Deferred: maker-checker approval of lock changes.
- [x] T-174 Day book: `GET accounting/reports/day-book`, vouchers in date order with the whole-range total, paged on the server; web tab on `AdvancedDataTable`. No new tables.
- [x] T-175 Ledger: `GET accounting/reports/ledger`, opening balance, running balance per line (correct across pages), closing balance; web tab on `AdvancedDataTable`. No new tables.
- [x] T-176 Trial balance: `GET accounting/reports/trial-balance`, opening, period and closing per ledger with column totals and a `balanced` flag; web tab (plain table: it needs a totals footer). Deferred: the nightly verifier job that checks `balanced` for every tenant.
- [x] T-177 Bill-wise receivables and payables with ageing. PR 1 parties (`0005`), PR 2 bills created by a voucher line with a `bill` block (`0006`), PR 3 allocation, auto-allocation and the ageing report (`0007`; allocations reference the settlement line, DB-locked caps, a voucher with live allocations cannot be reversed, allocation is admin-only). Remaining for T-177: the web tabs (Parties, Bills, Ageing), together with invoice and expense entry.
- [x] Common UX primitives (2026-12-12), additive only: `PageShell` (header, tabs, padded body) and `AsyncBoundary` (loading, error, empty) in ui-common; `useAsyncData` (load with stale-response guard) and `useAccess` (admin, read-only, canConfigure) hooks. Adopted so far only in the Accounting nav and its `useCanConfigure`. Pages that the other UI agent is editing (accounting, crm, employees, departments, calendar) move over once those edits land, with `useLoad` and the per-module `useCanConfigure` replaced by these.
- [x] Invoice entry (sales and purchase) and expense booking, API (requested 2026-12-12): `POST accounting/invoices/sales|purchase`, `POST accounting/expenses`, over the posting engine, no new tables; sales bill number is the gapless voucher number.
- [x] Invoice and expense web forms: Accounting tab "Invoices and expenses" (sales invoice, purchase invoice, expense paid now or on credit), item lines with currency-aware `MoneyInput`, exact bigint total, idempotency key reused for a retry of the same content. Built on `useAsyncData`, `AsyncBoundary` and `Tabs`. Not verified in a browser.
- [x] T-177 PR 4 web tabs: Parties (create, edit, delete), Bills (server filters by direction, status, party; Allocate dialog), Receipts and payments (unapplied, Auto-allocate), Ageing (as-of date, custom bucket edges, totals row). Allocate and auto-allocate show only for owners and admins (`useAccess().canConfigure`), because the server needs `accounting:bills:update`; party create and edit use `canWrite`, delete uses `canConfigure`. Idempotency keys are reused for an identical retry. Not built: reversing an allocation from the UI (there is no list-allocations endpoint yet), the shared `BillAllocationDialog` and `AgeingBuckets` in ui-common were not used (English-only strings, fixed four buckets, no settlement-line concept). Not verified in a browser.
- [ ] T-178 GST and tax lines (dated rule data, `add-tax-type`).
- [ ] T-179 Banking and reconciliation.
- [x] T-180 Financial statements: `GET accounting/reports/profit-loss` and `balance-sheet` (group-tree rollups, contra handling, profit to date in equity, balanced flag). Pure `domain/statements.ts` (8 unit tests), e2e `accounting-statements.e2e-spec.ts` (5). Web page and cash flow not built.
- [x] T-181 Consumer for `crm.lead.converted` (`accounting/events/crm-lead-converted.handler.ts`): creates a customer party `CRM-<account uuid>` with its sub-ledger and links the CRM account in the relay's own transaction (`PartiesService.createInTx`, `CrmService.getAccountInTx/linkAccountingPartyInTx`), idempotent on `crm_account_id`, skips an account already linked. No chart installed: 409, relay retries then dead-letters. Worker now loads `OrgModule` + `AccountingModule`. e2e `accounting-crm-link.e2e-spec.ts` (5). No posting, so no `postWithin` audit.
- [x] Period locks with a from and a to date (`0011_period_ranges.sql`, `POST accounting/periods/ranges` and `/:id/unlock`, trigger-enforced, no overlap, Periods tab card). Unit `period-lock.spec` (+4), e2e `accounting-period-ranges.e2e-spec.ts` (8).
- [ ] Web screens still missing for Accounting: voucher entry (`VoucherEntryGrid` exists in `ui-common`), custom group, ledger, voucher type and series forms, base-currency setting. Role-aware install buttons are in.
- [ ] Per module: k6 (chart, numbering and posting flows exist), Grafana (`accounting.json`), CSV in the worker, `docs/modules/accounting-module.md` update (named so it does not collide with the spec `ACCOUNTING.md` on case-insensitive file systems).

- [x] T-178 PR 1: tax codes, dated insert-only rates (`0009_tax.sql`), party tax profiles, tax settings, pure line-level calculator, sample preset (`verified: false`, loaded through core/rules-runtime), `tax/preview`, role migration 0013 and a union-aware role-migrations spec. e2e `accounting-tax.e2e-spec.ts` (9). Decisions taken (recommendations approved 2026-12-12): India-style sample pack, inclusive pricing in v1, no tax on posted vouchers, tax stays in accounting.
- [x] T-178 PR 2: `ac_tax_lines` (append-only, `0010_tax_lines.sql`), tax on sales and purchase invoices and expenses posting to `TAXOUT-` and `TAXIN-` component ledgers, deferred sum check, currency check, settings lock after the first tax line, `GET accounting/tax/lines`. Unit `tax-plan.spec` (5), e2e `accounting-invoice-tax.e2e-spec.ts` (11). Not built: blocked and partial input credit, returns, web UI.
- [ ] T-178 PR 3: web tax-code setup, tax column on the invoice form. PR 4: k6, golden fixtures, docs.

### Phase 2b: Inventory (`inventory`) and branches (`core/org`): INV-0 and INV-1 done
Requested 2026-12-12: item master, tax per item, inventory management with branch transfers. Full plan, schema, API, PR split (INV-0 to INV-10) and nine open decisions in `docs/modules/inventory-module.md`. Hard dependency: T-178 for per-item tax calculation; everything else can start before it.
- [x] Nine decisions confirmed ("go with the recommendations", 2026-12-12).
- [x] INV-0: ADRs 0089 to 0091, `org` and `inventory` contracts with every action up front, default role grants, core migrations 0011 and 0012 (applied to `demo` and `zyn`), role-migrations spec extended.
- [x] Decision 1 changed and approved (ADR 0089 accepted): branches are a core tenant table plus `BranchesService` in `core/org`, not a module.
- [x] INV-1: `drizzle/tenant/0003_branches.sql` (applied to `demo` and `zyn`), `core/org` (`/org/branches` list, create, get, update; no delete, deactivate instead; code fixed after creation; unique ignoring case), `BranchesService.assertUsable` for other modules, e2e `org-branches.e2e-spec.ts` (6 tests: no feature needed, validation, roles, tenant isolation). Branch web page not built yet (INV-8).
- [x] INV-1b: nullable `branch_id` on `ac_vouchers` (`0008_voucher_branch.sql`, applied; no FK; ADR 0091). `branchId` is optional on manual vouchers, invoices and expenses, validated through `BranchesService.assertUsable` (unknown or inactive branch is 400), hashed only when present (the pinned-hash test is unchanged), and inherited by reversals without re-checking. Branch-wise reports are not built (they need an optional `branchId` filter on the reports).
- [ ] INV-1 branches, INV-2 items, UoM, categories, accounts, dated tax codes, INV-3 stock engine and weighted-average valuation, INV-4 accounting journals and invoice item lines, INV-5 branch transfers (in transit), INV-6 reports and verifier, INV-7 per-item tax (after T-178), INV-8 and INV-9 web, INV-10 worker CSV, k6, Grafana.

### Phase 3: People (`people`), tasks T-200 to T-209 in order
- [ ] Extend `employees` and `departments`: identifiers, documents, employment history, org structure.
- [ ] Holidays.
- [ ] Leave: policies, ledger, requests, approvals.
- [ ] Shifts.
- [ ] Punches and attendance (mobile punch in `apps/mobile`).
- [ ] Regularisation.
- [ ] Self-service profile.
- [ ] Per module: PII flags, k6, Grafana, worker CSV, `docs/modules/people.md`.

### Phase 4: Payroll (`payroll`), tasks T-210 to T-220 in order
- [ ] Salary components with a formula DSL (`add-salary-component`).
- [ ] Structures and revisions.
- [ ] Regular run.
- [ ] Statutory presets: PF, ESI, PT, LWF, gratuity, bonus (`add-statutory-component`). Dated rule data, marked as planning defaults.
- [ ] TDS.
- [ ] Payslips and payment files.
- [ ] Loans and arrears.
- [ ] T-220: post the payroll journal into Accounting by event. People to Payroll goes through the People public service or events.
- [ ] Audit events on every payroll and money change, immutability of locked runs, k6, Grafana, `docs/modules/payroll.md`.

## Standing rule: no hard-coded values (requested 2026-12-12)
Nothing tunable may be a literal inside logic. Every limit, threshold, rounding mode, bucket edge, retry count, page size, code prefix, number format, and ledger or group mapping comes from one of: the config service (`.env`, validated schema), tenant settings, or versioned, dated rule data (presets marked `verified: false`). Its default is declared once, in that source, never inline. Structural names (feature keys, permission keys, event names, table and column names) are contracts, not tunables, and stay as typed constants in `@boilerplate/contracts`. The rule is added to `CLAUDE.md` and applies to every item below and in the backlogs.

Audit of what exists (2026-12-12), each a remediation PR (R-n), smallest first:
- [ ] R-1 Tax rounding mode is the literal `HALF_UP` in `tax.service.ts` (preview and posting): move to the tax rule data per tax type (rounding mode and point), read through `core/rules-runtime`, and record it on the tax line snapshot.
- [ ] R-2 Input-credit treatment is hard-wired (`recoverable: 'full'` for every input line in `domain/tax-plan.ts`): derive it from the rate class and rule data (full, partial with a ratio, blocked), which also closes the "blocked and partial input credit" gap.
- [ ] R-3 Tax ledgers are found by a string convention (`TAXOUT-<component>`, `TAXIN-<component>`) and group template codes (`duties-taxes`, `tax-receivable`): replace with explicit tenant settings mapping each tax component and direction to a ledger (and the parent group for auto-creation), editable on the tax settings screen.
- [ ] R-4 Party control groups and sub-ledger codes are literals (`trade-receivables`, `trade-payables`, `R-<code>`, `P-<code>`): move to accounting settings (control group per party kind, ledger code format).
- [ ] R-5 CRM-created party codes use a literal `CRM-` prefix: take the prefix and format from a numbering series for parties (`core/numbering`, configurable).
- [ ] R-6 Default ageing buckets `[30, 60, 90]` (`DEFAULT_EDGES`): a tenant setting, with the request override kept.
- [ ] R-7 Minimum reason length `3` for reopening a period (through-date and range locks): a setting (shared by every "reason required" rule).
- [ ] R-8 `HISTORY_LIMIT = 100` in the periods service: page the history through the list envelope instead of a fixed cut.
- [ ] R-9 Event relay tuning is inline (`MAX_EVENT_ATTEMPTS = 8`, sweep every `30_000` ms, backoff curve): move to the validated config loaders with the defaults declared in the config schema.
- [ ] R-10 System ledgers are looked up by code string (`SYS-ROUND-OFF`, `SYS-SUSPENSE`, `SYS-OPENING-BALANCE`, ...): add an accounting settings map from role (round-off, suspense, opening balance, retained earnings, FX gain and loss) to ledger id, set when the default chart is installed; code asks for a role, never a code string.
- [ ] R-11 The default chart (`group-tree.template.ts`) and voucher-type set (`voucher-types.template.ts`) are TypeScript constants: turn them into versioned preset packs loaded through `core/rules-runtime` (installable, immutable, marked `verified: false`), like the tax preset.
- [ ] R-12 Fixed picker and list sizes in the web forms (for example the 500-row ledger picker): server-side lookup with a limit from the list envelope or a user setting.
- [ ] R-13 Review the remaining inline numbers and strings in `modules/**` (domain and services) and move each to config, settings or rule data; currency exponents (ISO reference data) and the default role grants become data packs, not inline tables.
- [ ] R-14 Guard against regression: an ESLint `no-magic-numbers` rule on `modules/**/domain/**` and `*.service.ts` (allow 0, 1, -1, and the scale constants exported by `core/money`), warnings first, errors once R-1 to R-13 are done; plus a settings and config registry in `docs/best-practices/` listing every tunable, its source and its default.
Order: R-1 to R-3 before T-178 PR 3 (the tax setup screen needs them), R-10 and R-11 before T-179 and the inventory opening-stock journal (both use system ledgers), R-14 last.

## Gap backlog from the old software (requested 2026-12-12)
The old software's Parties, Banks, Employees, GST Rates, UQC Codes and HSN/SAC specs were compared with what exists. The old software is a scope reference, not a source of truth: it may contain bugs, so only real capability gaps are planned here and its quirks are listed under "Not ported". Everything below follows the standing rules (schema-per-tenant, minor-unit money, dated rule data marked `verified: false`, one posting path, generators first, one task per PR, spec shown and confirmed before code).

### Accounting: parties v2 (after T-178 PR 3; each is its own PR)
- [ ] P-1 Identity and registration: `registration_type`, tax identifier with format check and uniqueness, a state master (dated rule data), cross-field rules (identifier required unless unregistered, state matches the identifier prefix), contact person, address, city, postal code. Extends `ac_parties` and the tax profile; no second party table.
- [ ] P-2 Tax identifier history: append-only `ac_party_tax_id_history` (old, new, changed_at, changed_by), written in the same transaction as the change; read-only list endpoint. The identifier is PII: never logged or put in audit metadata.
- [ ] P-3 Credit terms: `credit_limit_minor` (bigint) and `credit_days`; credit days default a bill's due date; going over the limit returns a non-blocking `warnings[]` in the response (the old flash message), never a silent block.
- [ ] P-4 Opening balance: a dated opening voucher through `PostingService` against `SYS-OPENING-BALANCE`, idempotent, with Dr or Cr; a later change is a reversal plus a new voucher (vouchers are immutable).
- [ ] P-5 Party CSV import and export in the worker (covers the new fields), search across contact person, city and tax identifier, filters by kind and status, web form sections for all of the above.

### Accounting: banking (T-179, split into PRs; table spec goes into this file before coding)
- [ ] B-1 `ac_bank_accounts`: type (savings, current, overdraft, cc, wallet), bank name, branch, IFSC-style code, wallet id, `overdraft_limit_minor`, account number (PII: masked in responses, last four shown), ledger created in the same transaction and kept in step, active flag (deactivate, never delete once posted).
- [ ] B-2 Branch access: `ac_bank_branch_access` (bank account, branch id via `core/org`, no FK), enforced when a user lists or picks banks.
- [ ] B-3 Opening balance as a dated voucher, with a non-blocking warning when a credit opening exceeds the overdraft limit.
- [ ] B-4 Bank picker for payment, receipt and contra vouchers (replaces choosing a raw ledger).
- [ ] B-5 Statement import in the worker (append-only statement lines), matching to voucher lines, reconciliation with cleared and uncleared items, reconciled-balance report.

### Accounting: tax masters (T-178 PR 3 and after)
- [ ] G-1 Web tax-code and rate setup page, tax column on the invoice form (T-178 PR 3), with a clear message that a wrong rate is fixed by a new dated row.
- [ ] G-2 Decide and, if wanted, build "retire a rate" (a zero-rate row from a date) as an explicit action.
- [ ] G-3 `ac_hsn_sac_codes` (type HSN or SAC, code normalised to upper case, unique per type and code, description, active) and `ac_uqc_codes` (code, description, active): generated with `generate:model`, server-side lookup endpoint for item and tax-code forms, deactivate when in use, audited. Contracts resources `hsn-sac-codes` and `uqc-codes` plus a role migration.
- [ ] G-4 Bulk CSV import of the HSN/SAC master and the UQC list in the worker; the shipped lists are immutable presets marked `verified: false`.
- [ ] G-5 HSN or SAC reference on items and a UQC reference on units of measure (part of INV-2); statutory digit-length rules as dated rule data.

### People: employees extension (Phase 3, before holidays and leave; confirm the spec first)
- [ ] H-1 Core HR fields on `employees`: code from `core/numbering` (gapless, race-safe), joining and leaving dates (leaving after joining, not in the future for joining), type, designation, branch id, active flag; a leaving date makes the employee inactive and reactivating clears it.
- [ ] H-2 Identifiers and bank details with PII flags: tax id (PAN-style), national id (masked, last four only, excluded from exports by default), provident-fund and insurance numbers, bank account (masked) and its code; format checks and normalisation (case, digits only).
- [ ] H-3 Field-level access: users without the manage permission do not see or change identifiers, bank or salary-related fields (explicit omit or 403, not silent nulling).
- [ ] H-4 Employment history (join, leave, rehire) and rehire linking through the tax id, with a non-blocking duplicate warning in `warnings[]`.
- [ ] H-5 Payroll-status history (payroll or non-payroll, effective month, remarks), owned by People and read by Payroll through the public service.
- [ ] H-6 List filters (type, status, joining-date range), CSV import and export covering the new fields, `people` permission resources and role migration.

### Payroll additions (Phase 4)
- [ ] Y-1 Statutory thresholds such as the insurance wage ceiling are dated rule data (planning defaults, `verified: false`), never constants; crossing one returns a `warnings[]` entry.
- [ ] Y-2 Salary and revision history lives with structures and revisions (T-211): old, new, increase and effective date, append-only. The base salary belongs to the structure, not to the employee row.
- [ ] Y-3 No per-employee ledger: payroll posts one journal into Accounting by event (T-220) to component payable ledgers.

### Inventory: gaps from the old Inventory Groups, GST Changes and Items specs (extend INV-2 to INV-10 in `docs/modules/inventory-module.md`)
Mapping: old inventory group = `iv_categories`; old item GST fields = the dated `iv_item_tax_codes` plus the HSN/SAC and UQC masters (G-3 to G-5); old stock transactions, lots and monthly records = `iv_documents`, `iv_stock_moves` and `iv_stock_levels` (INV-3).
- [ ] I-1 Categories (INV-2): unique code and unique name (case-insensitive, per tenant), code generated from `core/numbering` when omitted (the old `IG00001` idea, race-safe), optional description (max 2000), active flag, tree with the cycle check, list returns `itemCount` (and child count) per category from the server, server-side search and sort.
- [ ] I-2 Category delete guard: refuse delete while any item or child category references it (clear message), deactivate instead; deactivating a category does not hide its items.
- [ ] I-3 Items (INV-2): `alias` (searchable second name), SKU generated from `core/numbering` when omitted, name unique within a category (case-insensitive), SKU unique per tenant (case-insensitive), `is_active`.
- [ ] I-4 Units (INV-2): the base unit and an optional secondary unit are `iv_uoms` rows carrying a UQC reference (G-3, G-5); the secondary unit must differ from the base unit and its conversion is an integer ratio greater than zero (numerator and denominator), stored per item; no secondary unit means no conversion row.
- [ ] I-5 Item ledgers (INV-2): purchase and sales ledgers (or inventory asset, cost of goods sold, income, purchase or expense, adjustment) are validated by ledger nature: purchase or expense side must be an asset or expense ledger, sales side an income ledger; a stocked item must resolve all of them (already planned), with the nature checks added.
- [ ] I-6 Item tax (INV-2, dated, no rate on the item): a taxable item has a tax code row and an HSN or SAC reference (required when taxable, shape check by the dated digit-length rule, G-5); a non-taxable item has neither; each change adds a dated `iv_item_tax_codes` row, never an edit.
- [ ] I-7 Opening stock (INV-3): per branch and warehouse rows of quantity (scaled integer), unit cost and amount in minor units, with an exact integrity check (`amount = round(quantity x unit cost)`, one rounding point, no tolerance band), no duplicate branch and warehouse rows, dated opening documents (default: start of the fiscal year from the tenant setting, overridable), through `iv_documents` and `StockService`, idempotent; a correction is a reversal document plus a new one.
- [ ] I-8 Opening stock journal (INV-4): Dr the inventory asset ledger, Cr `SYS-OPENING-BALANCE`, through `PostingService` in the document's transaction, audited; a zero amount posts nothing; reversal reverses both.
- [ ] I-9 Item change history (INV-2 and INV-6): the dated tax-code rows and the unit-conversion rows are the history (conversion changes add a dated row, never an edit); a read-only timeline `GET inventory/item-history?type=tax|conversion` (item, previous, new, effective date, changed by) ordered by effective date then id, paged on the server, excluding deleted items, `inventory:items:read`; for a tax change the rate in force on that date is resolved from the tax rule data for display only.
- [ ] I-10 Warnings (all inventory writes): a change that affects future documents returns structured `warnings[]` (a tax-code or conversion change: posted documents keep their snapshot; deactivating an item that still has stock: new documents against it are refused, reversals are allowed); web shows them as notices.
- [ ] I-11 Item delete rule: allowed only while no stock move, document line or tax line references the item; otherwise refuse with "deactivate instead". No cascading deletes of stock rows.
- [ ] I-12 Stock read surface for other modules (INV-3, INV-6): exported `stock on hand` and `stock value` per item, branch and warehouse (`InventoryPort`, ADR 0090) so sales, purchases, transfers and valuation reports read one source; monthly valuation snapshots are a report over moves, not a stored table.
- [ ] I-13 Web (INV-8): category tree with item counts, item form (units, ledgers, tax code and HSN with server-side lookup, opening stock rows), the item-history timeline page.
- [ ] I-14 Worker CSV (INV-10): categories, items (with units and tax code) and opening stock, with the exact-amount check per row.

### Not ported (old-software behaviour that is a defect or does not fit)
- Money as floats or decimals: all amounts are bigint minor units.
- Soft delete of records that postings reference: records are deactivated or refused, because posted vouchers are append-only.
- An "upsert" opening journal that can be rewritten: corrections are reversal vouchers.
- One ledger per employee: payroll uses component ledgers.
- Hard-coded statutory values (wage ceilings, slabs) and hard-coded role names: dated rule data and the RBAC contracts instead.
- Company-scoped checks (group belongs to company, branch matches group company): one company per tenant schema.
- Plain-text national id and bank account storage and logging: masked, flagged PII.
- Employee code "latest plus one with a collision loop": `core/numbering`.
- Silently nulling restricted fields: explicit omit or 403.
- Flash-message warnings: structured `warnings[]` in the API response.
- Editing a rate in place or deactivate-and-recreate: rates are insert-only and dated.
- Ledger names suffixed `(2)`, `(3)`: unique codes, names may repeat.
- Livewire-specific guards (`Schema::hasTable`) and per-page sizes fixed by the table component: standard list envelope.
- A forced `nature = A` on inventory groups: a category has no nature; the ledgers it maps to carry theirs.
- An amount tolerance band (plus or minus 0.01) on opening stock: integer minor units are checked exactly.
- History stamped with the time of the edit (`changed_at = now()`) instead of the effective date: dated rows carry the effective date.
- Item history written only by one controller path (a change made elsewhere is missed): the dated rows are the history.
- A GST rate percentage stored on the item: the item holds a tax classification code only; rates live in rule data.
- Hard-coded ledger group codes (`ISIH`, `CULI`, `IX`) for opening stock: ledger mapping through item accounts and `SYS-OPENING-BALANCE`.
- Deleting or rewriting the opening journal when the amount becomes zero, and deleting stock lots, records and transactions when an item is deleted: stock moves are append-only.
- Silent fallback company and branch resolution chains: one company per tenant, branch given explicitly or from `core/org`.

### Cross-cutting, every phase
- [ ] Release flag per PR plus the module feature key, default off.
- [ ] Unit tests on pure calculations (posting, payroll, tax).
- [ ] k6 scenario and Grafana dashboard per new module.
- [ ] Update `docs/modules/*.md` as each module lands (`crm.md` and `accounting-module.md` exist; `people-module.md` and `payroll-module.md` will be named the same way because `PAYROLL.md` is already the spec).
- [ ] `pnpm audit` whenever dependencies change.
- [ ] Optional later: financing, assets, marketing/WhatsApp feeding CRM.

## Decisions taken that are hard to reverse (object before T-173 builds on them)
1. **Posted vouchers are immutable in the database** (triggers on UPDATE, DELETE, TRUNCATE). Corrections are reversal vouchers only. A wrong voucher can never be fixed in place.
2. **One base currency per tenant**, set before the first posting and locked once a voucher exists. A stray USD voucher cannot be undone. Tenant settings default to USD, so the currency must be chosen explicitly (`PUT accounting/settings/base-currency`). Multi-currency and FX are out of scope for T-170 to T-181.
3. **The T-number mapping** (T-170 to T-181 above) is assumed, because the saas-starter task documents are not in the repo. Confirm or correct it.
4. **Migrations are recorded by file name per tenant**, so an applied file never changes. T-171 and T-172 therefore live in `0002` and `0003`; `generate:model --migration=000N_name.sql` writes a new file.
5. **Reversal is admin-only** (`accounting:vouchers:reverse`); members can post. Settings reuse the `periods` permissions.
6. **Audit is written after commit** to the core audit store (a different database); the outbox event is the record that commits with the voucher. Amounts are never in audit metadata.

- **Party ledgers (T-177):** a party owns its own sub-ledger(s) under Trade Receivables/Payables (not a shared control ledger), because the append-only voucher lines have no party column. Changing this later means adding `party_id` to the lines table and re-pointing every report.
- **Default menu:** modules name a `category` and `order` in `module.config.ts`; the sidebar groups by category (Business, People, Workspace, Intelligence) and Menu order starts from the same default, with a Reset button.

## Platform fixes made along the way
- `generate:model` names permissions after the model (`accounting:series:read`), which role grants built from the contracts never include. `permissions.spec.ts` now guards accounting; extend it to each new business module (People, Payroll) or add a `--resource` flag to the generator.
- Platform (super-admin) sessions no longer see tenant-only sidebar items; they have no tenant id, so Members and Roles failed with "Malformed identifier or value".
- Existing tenants must have the platform tables from `drizzle/tenant/0002` (`event_outbox`, `event_inbox`, `number_series`) before they use CRM conversion or any posting. Run `pnpm migrate:tenants` (or `node scripts/database/migrate-tenants.js` locally) after pulling. The local `demo` tenant was missing them and is now migrated.
- Reversal retries replay by idempotency key regardless of date, and a deactivated voucher type no longer blocks reversing vouchers already posted under it.
- Missing English strings for the Accounting tabs, voucher types and read-only notice (they showed as raw keys) are added.
- `ListQueryDto.filters` returned 400 on every filtered list endpoint (parsed filters stayed plain objects); fixed with a regression test.
- `useModuleRoutes` uses `Promise.allSettled`, so one broken module no longer empties the sidebar; Vite no longer prebundles `@boilerplate/ui-common`.
- `/admin/*` platform pages are hosted in the sidebar shell (`AppShell`) instead of the top-bar-only `SuperAdminShell`, which is now unused.
- Impersonation sessions are read-only viewers by design, so "Requires permission(s): accounting:groups:create" appears when an impersonated user clicks an install button. The buttons are now hidden unless the session is an owner or admin and not impersonated.
- `generate:model` (multi-resource modules) and its `--migration` flag; k6 CRM and accounting scenarios replaced the generated stubs that duplicated an export and broke `main.js`.

## Open questions
0. Gap backlog decisions: (e) the old inventory groups carry a food-cost flag (default true); it is domain-specific, so it is not planned unless you want a generic cost-class flag on categories; (f) are stock lots (batch tracking) still deferred to v2, as in the nine decisions;  (a) should phone or email be unique on a party? (the old software enforces phone; shared numbers make it a risk, so it is not planned unless you say so); (b) may an opening balance be posted on any date, or only before the first voucher; (c) do HSN/SAC and UQC live in `accounting` beside tax (recommended) or in `inventory`; (d) is "retire a rate" (G-2) wanted.
1. Is the `T-170` to `T-220` task list available anywhere? Without it, task order is taken from your brief only.
2. Should the `old/control`, `old/control copy` and `old/examples` content be recovered from git history or elsewhere? It was deleted and `old/` was gitignored.
3. Reword the "chore: money fix skill" commits before the `core/money` PR?
