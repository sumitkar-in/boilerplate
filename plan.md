# Plan: Accounting first, then HRMS and Payroll

Updated 2026-12-12 (after multi-branch, Branches screen and per-user branch access). This replaces the long status tracker. Steps follow the life of a transaction in the books: set up, record, post, settle, tax, bank, report, close the year.

- **Specs:** `docs/modules/{ACCOUNTING,TAX,PAYROLL,MARKETING}.md`, `docs/architecture/MONEY.md`.
- **Phases and PR rules:** `docs/DELIVERY-PLAN.md`. **Gate on every PR:** `pnpm lint && pnpm build && pnpm --filter api test`.
- **Legend:** [x] done, [ ] to do. IDs in brackets (T-, R-, P-, B-, INV-, G-, H-, Y-, I-) are the old tracker's, kept so nothing gets lost. The full text of every ID, the old "Completed" log, the platform fixes and the "not ported" list are in `docs/plan-detail-2026-12.md`.

## 1. Status at a glance

| # | Step (accounting term) | Status |
|---|---|---|
| 1 | Foundation: money, events, numbering, rules | Done |
| 2 | Set up the books: chart of accounts, voucher types, series | Done |
| 3 | Record entries: vouchers, sales and purchase invoices, expenses | Done |
| 4 | Post and protect: posting, reversal, period locks | Done, including maker-checker for lock changes |
| 5 | Receivables and payables: parties, bills, settlement, ageing, parties v2, undo allocation | Done |
| 6 | Tax: codes, rates, tax lines, country and state lists | Done except k6 and fixtures (PR 4) and the HSN, SAC, UQC masters |
| 7 | Banking and reconciliation | Done (B-1 to B-5) |
| 8 | Reports: day book, ledger, trial balance, P&L, balance sheet, branch filters | APIs, branch filters, statement screens, cash flow and nightly verifier done |
| 9 | Stock and branches | Branches, items, units, warehouses, stock ledger, count sheets, stock screens and forms, and stock journals into Accounting (INV-4) done; item tax, HSN/SAC/UQC masters, stock reports, nightly stock check, CSV, k6, Grafana pending |
| 9b | Cost centres | Done |
| 9c | Retail module (simplified) | Built: counter billing, purchase entry, GRN, returns, day report, PDF prints (ADR 0101). Not built: partial returns, discounts, loyalty, walk-in party, k6 and Grafana |
| 9d | Backend PDF engine | Built: engine, letterhead, accounting, inventory, assets and retail prints (ADR 0102). Not built: ledger report, day book, ageing, cash flow, audit trail PDFs, worker rendering |
| 10 | Year-end close | Not planned yet (added below) |
| 11 | Fixed assets and loans | Later |
| 12 | HRMS | Not started |
| 13 | Payroll, posting one journal into Accounting | Not started |
| - | Clean-up: remove hard-coded values (R-1 to R-14) | R-1 to R-4, R-6, R-10, R-11 done; the rest runs alongside |

CRM (leads, deals, accounts) is finished and already creates customer parties in Accounting.

## 2. Next moves, in this order

Done since the last update: R-1 to R-4, R-6, R-10, R-11, the Step 2 forms, the voucher entry screen, the Settings tab, tax country and state lists, Parties v2 (P-1 to P-5), undo allocation, branch filters on every report, per-branch totals (API), per-user branch access, and the Branches screen.

1. ~~Maker-checker for lock changes~~ done (ADR 0093 is `proposed` until accepted).
2. ~~Cost centres~~ done. **Retail module** (step 9c): spec below; nothing is built until you confirm it.
3. **Statements screen**: P&L and balance sheet pages on top of the finished APIs, then cash flow (indirect first).
4. **T-179 banking** (B-1 to B-5).
5. **T-178 PR 4** (k6, golden fixtures, docs) and **G-2 to G-5** (retire a rate, HSN, SAC and UQC masters with bulk import).
6. **INV-2 onward** (items, inventory groups, stock). The retail module sits on top of this.
7. **Year-end close** (step 10).
8. **Remaining clean-up**: R-5, R-7 to R-9, R-12, R-13; **R-14** last (lint rule for magic numbers).
9. **HRMS**, then **Payroll**: each needs your approval of the module list, schema and commands first.

## 3. The steps

### Step 1. Foundation (done)
- [x] `core/money`: integer minor units, explicit rounding, exact allocation, currency checks.
- [x] `core/events`: outbox and inbox, so an event commits or rolls back with its data.
- [x] `core/numbering`: gapless numbers per series and period.
- [x] `core/rules-runtime`: dated, versioned rule data with a `verified` flag.
- [x] `core/workflow` (ranks, state transitions) and the money UI components.

**Done when:** no amount is a float anywhere; a rolled-back document gives its number back.

### Step 2. Set up the books
- [x] T-170 Chart of accounts: groups and ledgers by nature, default chart, role grants, tree page.
- [x] T-171 Voucher types and numbering series, per period, with format lock and preview.
- [x] One base currency per tenant, locked after the first voucher; the setting is on the Periods tab.
- [x] Forms: custom group, ledger, voucher type and series. Chart tree gets New group, New ledger, add-ledger-under-group and edit; voucher types page gets New type, New series and edit. System rows stay locked; the server's rules come back as toasts.
- [x] R-4, R-10, R-11: control groups, system ledgers (round-off, suspense, opening balance, retained earnings, FX) and the default chart come from settings and presets, not code. Chart and voucher types are rule packs; `ac_party_settings` and `ac_system_ledgers` are filled by the chart install; code asks `AccountingSettingsService.systemLedgerId(db, role)`; routes `GET settings/maps`, `PUT settings/system-ledgers`, `PUT settings/party-control` under the periods permissions. Settings tab on the web (built-in ledgers, party ledgers, ageing buckets).

**Done when:** a new tenant installs a chart, picks a base currency and can add its own groups and ledgers from the screen.

### Step 3. Record entries
- [x] Sales invoice, purchase invoice and expense (paid now or on credit), API and web forms.
- [x] Branch on a voucher (optional), validated against the branch list.
- [x] Manual voucher entry screen: journal, payment, receipt, contra. New Vouchers tab; payment and receipt take one balancing line on the cash or bank account, contra moves one amount, journal is free debit and credit rows. Server checks balance, lock and numbering.

**Done when:** every voucher type can be entered from the screen and posts a balanced entry.

### Step 4. Post and protect (done)
- [x] T-172 One posting path. Debits equal credits at commit. Posted vouchers cannot be changed or deleted (database triggers). Corrections are reversal vouchers, admin only.
- [x] T-173 Period locks, by through-date and by date range, with a reason to reopen and an append-only lock log.
- [x] Maker-checker for lock changes (ADR 0093, migration `0019`): tenant setting, off by default; a second person with `accounting:periods:approve` approves; turning it off also needs approval.

**Done when:** no tool, API or SQL statement can alter a posted entry.

### Step 5. Receivables and payables
- [x] T-177 Parties with their own sub-ledgers, bills raised by voucher lines, allocation of receipts and payments, auto-allocation, ageing, and the four web tabs.
- [x] T-181 A converted CRM lead becomes a customer party automatically.
- [x] R-6: ageing buckets are a tenant setting (`PUT accounting/settings/ageing-edges`, null goes back to the default declared in `domain/ageing.ts`; a request's `edges` still wins).
- [x] Parties v2, one PR each:
  - [x] P-1 registration type, tax identifier format check, contact and address (`ac_party_details`, `PUT accounting/parties/:id/details`). The state is the party's tax profile jurisdiction; the id prefix must match it. Rules are rule data (`verified: false`) checked on write only; existing parties have no type chosen and stay valid.
  - [x] P-2 tax identifier history, append-only (`ac_party_tax_id_history`, `GET accounting/parties/:id/tax-id-history`). The first row's previous value is the id at creation. A party with history cannot be deleted, only deactivated.
  - [x] P-3 credit limit and credit days (`ac_party_credit`, `GET|PUT accounting/parties/:id/credit`). The limit is minor units in the base currency and only warns: a sales invoice returns `warnings[]` and still posts, worked out as the receivable stood right after that voucher so a replay warns the same. Credit days default a sales or purchase bill's due date. Not applied to expenses on credit.
  - [x] P-4 opening balance as a dated opening voucher (`POST accounting/parties/:id/opening-balance`). Date rule: on or before the first non-opening voucher, so any number of parties can each take one. One live opening voucher per party (409; correct it by reversing). An owed balance carries a bill; an advance does not. Posted against the opening-balance system ledger through `postWithin`; audit written after commit.
  - [x] P-5 CSV import and export in the worker (`POST accounting/csv/import|export`, job status and download routes), plus server-side filters on the list (kind, active, registration type, search). Import goes through the same create path as the API and is safe to re-run: a code that exists is counted as `existing` and left alone. Opening balances are not imported; post them per party (P-4).
- [x] Undo an allocation from the screen: the bill view lists what was applied (`GET accounting/bills/:id/allocations`) with Undo on the live ones, for the configure role. An undo adds a mirror row; the original stays on record.

**Done when:** total ageing equals the Trade Receivables (or Payables) control balance in the trial balance.

### Step 6. Tax
- [x] T-178 PR 1: tax codes, dated insert-only rates, party tax profile, line-level calculator, sample preset (`verified: false`).
- [x] T-178 PR 2: tax lines on invoices and expenses, posting to output and input tax ledgers.
- [x] R-1, R-2, R-3 (migration `0012`): rounding mode (tenant setting, else the preset's), input credit per rate class (`recoverable` or `blocked`, stored on each tax line) and the component-to-ledger map are data, seeded from the preset and editable under `accounting:tax-settings:*`. Open: partial credit (needs a split row per component, so a new migration), not built.
- [x] T-178 PR 3 / G-1: Tax tab (codes table, dated rates dialog, collapsed setup panel) and the tax column on invoices and expenses. A wrong rate is fixed with a new dated row, never an edit.
- [x] Country and state lists: the tax settings take a country; choosing India fills the state picker with the 38 state and territory codes (rule data `accounting.jurisdictions.in.sample`, `verified: false`, West Bengal also found by Paschimbanga and PBG). Party tax profiles, expense counterparties and the company jurisdiction are checked against the list once a country is chosen; with none chosen, free-text codes work as before. Adding a country is adding one rule file.
- [x] T-178 PR 4: k6 tax flow, 22 golden fixtures, docs (reverse charge, nexus, withholding and stacked fixtures wait for those features).
- [x] G-2 retire a rate: `POST accounting/tax-rates/retire` adds a dated retired row (accounting `0028`); a document dated on or after it finds no rate (409), older ones keep theirs, a later dated rate brings it back.
- [x] G-3 to G-5 HSN/SAC and UQC masters (`ac_hsn_codes`, `ac_uqc`, accounting `0028`), UQC defaults from rule data (`verified: false`), CSV import and export in the worker (`hsn-codes`, `uqc`). Permissions follow `tax-codes`. Open: web screens, items pointing at an HSN or SAC code.

**Done when:** a tax return total equals the balance of the tax ledgers for the same period.

### Step 7. Banking and reconciliation (T-179)
- [x] B-1 Bank accounts (type, overdraft limit, masked account number) with their own ledger.
- [x] B-2 Which branches may use which bank account.
- [x] B-3 Opening balance as a dated voucher.
- [x] B-4 Bank picker on payment, receipt and contra vouchers.
- [x] B-5 Statement import in the worker, matching to voucher lines, reconciliation, reconciled-balance report.

**Done when:** book balance minus uncleared items equals the bank statement balance.

### Step 8. Reports
- [x] Day book (T-174), ledger with running balance (T-175), trial balance (T-176), profit and loss and balance sheet APIs (T-180).
- [x] Statements screens (Reports > Profit and loss, Balance sheet, Cash flow): groups expand to ledgers, each ledger amount opens the ledger report with the same filters. Cash flow is indirect; each balance sheet group has a class (cash, operating, investing, financing; unset follows the parent), seeded from the default chart, migration `0021`.
- [x] Branch filter on the day book, ledger, trial balance, profit and loss, balance sheet, bills, ageing and settlements (`branchId` = a branch, or `none` for vouchers without one; omitted = all). Each branch's trial balance and balance sheet balance on their own. A bill takes the branch of the voucher that raised it; a receipt or payment in another branch may settle it, so one branch's ageing equals its receivable control balance only while allocation stays inside the branch.
- [x] Branches screen (Setup > Branches) and a branch filter on the day book, ledger, trial balance, bills, ageing and settlements. The by-branch web tab was dropped in favour of the filter.
- [x] By-branch reports (API only): profit and loss and the trial balance with a column per branch, one for vouchers without a branch, and the consolidated total, from one grouped query (`GET accounting/reports/by-branch/{profit-loss,trial-balance}`). Every row's columns add up to its total, and each column of the trial balance balances.
- [x] Per-user branch access (ADR 0092): `org_user_branches`, `GET org/me/branches`, `GET|PUT org/users/:userId/branches`. A user with assigned branches (and without `org:user-branches:update`) sees only those branches' vouchers and reports, posts only to them, and gets 404 for anything else. Branch access card in Accounting settings; entry pickers and report filters follow the limit.
- [x] Nightly verifier: trial balance balanced and sub-ledgers equal control ledgers, for every tenant. Worker job on `ACCOUNTING_VERIFY_CRON`; also checks voucher totals, bill lines and allocation caps. A mismatch is logged and audited (`accounting.verifier.failed`); nothing blocks on it yet (year-end close will).

**Done when:** every figure drills down to its vouchers and the balance sheet balances.

### Step 9. Stock and branches (Inventory)
- [x] INV-0, INV-1, INV-1b: branches as a core table, contracts and roles, branch on vouchers.
- [x] Branches screen (Setup > Branches) and per-user branch access (ADR 0092): see step 8.
- [x] INV-2 Items, item groups, units (screens and API). [ ] Still open from I-1 to I-6: ledgers by nature, dated item tax code, HSN or SAC, unit conversions.
- [x] INV-3 Stock engine, weighted average, warehouses, opening stock, count sheets, screens and forms (ADR 0098, proposed).
- [x] INV-4 Stock journals into Accounting inside the document's transaction, period locks respected, reversal mirrors, `stock-reconciliation` report (migrations accounting `0025`, inventory `0003`). Open: opening-journal catch-up for documents posted before the link.
- [x] INV-5 Transfers with an in-transit stage and a GRN (goods received note): dispatch and each partial receipt are stock documents (`transfer_dispatch`, `transfer_receipt`) with their own journals (Dr Stock in transit / Cr Inventory; Dr Inventory and Dr Stock gain or loss / Cr Stock in transit), shortages written off with a reason, refused between branches under different tax registrations, a transfer document cannot be reversed. Tables `iv_transfers`, `iv_transfer_lines`, `iv_transfer_events` (inventory `0004`), new role `stock_in_transit` (accounting `0026`). No drafts: creating a transfer dispatches it. Open: cancel, in-transit and transfer-register reports, events, tax document for cross-registration transfers.
- [ ] INV-6 Reports and verifier. INV-7 Per-item tax. INV-8, INV-9 Screens. INV-10 CSV, k6, Grafana.
- [ ] I-9 to I-14: item change timeline, warnings, delete rule, stock read surface for other modules, item screens, item CSV (full text in the detail file).

**Done when:** stock value equals the Inventory control ledger.

### Step 9b. Cost centres (done; ADR 0095, migration `0020`)
- Tables in `accounting`: `ac_cost_centres` (code unique case-insensitively, name, optional parent, active) and `ac_voucher_line_cost_centres` (voucher, line, cost centre, `amount_minor` bigint, currency). The allocation table is append-only like voucher lines; a commit-time check makes a line's allocations add up to its amount whenever it has any.
- Which ledger natures may carry a cost centre is a tenant setting (default income and expense), not code.
- Reports: profit and loss and ledger take `costCentreId`; a cost centre by period pivot reuses the branch pivot. Posted allocations are never edited; a correction is a reversal, as for vouchers.
- Permissions `accounting:cost-centres:*`, a role migration, an allocation editor on each income or expense line of the entry forms, a Cost centres tab under Setup, CSV in the worker.
- Commands (after you confirm): `pnpm generate:model --module=accounting --model=cost-centre --prefix=ac --fields=code:string,name:string,parentId:uuid?,isActive:boolean`; the allocation table and its triggers are a hand-written migration `0020`. ADR first: "Cost centres as line allocations".
- **Done when:** the cost centre totals of a period add up to the profit and loss of the same period.

### Step 9c. Retail module (built in simplified form; the rest of this spec is still open)
- A new `retail` module with its own feature key (off by default) and permissions. Items master and inventory groups are INV-2 and live in `inventory` (ADR 0090); retail reads them through the inventory port. So the order is INV-2 to INV-4 first, then retail.
- Tables (`rt_` prefix): `rt_estimates` and lines (quotes, no posting, convertible to a bill), `rt_bills` and lines (sale at the counter, with a per-line dated tax code from the item), `rt_payments` (cash, card, UPI as a tenant list, never code). Numbers come from `core/numbering` series for estimates and bills.
- Posting: a finalised bill posts one sales voucher through Accounting's exported service (tax lines, receipts for the payments), and takes stock out through the inventory port, in one transaction; a return is a reversal, never an edit. Walk-in customers use a tenant-set default party.
- Web: a counter screen (item search, quantities, tax, payment), estimates list, bills list with print view; lists use `AdvancedDataTable`.
- Commands (after you confirm): `pnpm generate:module --name=retail --label="Retail"`, then `pnpm generate:model --module=retail --model=estimate|bill|payment ...` with the fields confirmed, `pnpm generate:frontend-module --name=retail --platform=web`, plus k6 and Grafana generators. ADR first: "Retail billing posts to Accounting".
- **Done when:** the day's bills total equals the sales and tax ledger movement of the day, and stock on hand equals the inventory control ledger.

### Step 10. Year-end close (added; not in the old tracker)
- [x] Closing entries move income and expense into retained earnings, with approval (ADR 0099, accounting `0027`, `year-close` endpoints, e2e `accounting-year-close`).
- [x] Opening balances roll into the next year (balance sheet ledgers carry on; income and expense are zeroed by the close).
- [~] Locked year and reopening with a reason are done. The audit trail is built (hash-chained, append-only, filtered list, verify, CSV export in the worker, tenant settings screen; core `0015`); the year-close screen is still open. Not built: field-level before and after values, read logging.

**Done when:** the new year opens with balances equal to last year's closing balance sheet.

### Step 11. Fixed assets and loans (later)
- [x] Assets finance core (ADR 0100): categories with a depreciation profile, register, capitalise, depreciation run posting through Accounting (straight line and written down value), disposal with gain or loss, summary by category, web screens. Tagging, RFID, custody, maintenance, audits, consumables and licences stay open.
- [ ] Loans, mortgages and deposits: one `loans` module, spec to be approved first.

### Step 12. HRMS (extends `employees` and `departments`)
- [ ] H-1 Core fields, employee code from numbering, joining and leaving dates.
- [ ] H-2, H-3 Identifiers and bank details, masked, hidden from users without permission.
- [ ] H-4, H-5 Employment history, payroll-status history.
- [ ] H-6 Filters, CSV. Then holidays, leave, shifts, punches, regularisation, self-service profile.

### Step 13. Payroll
- [ ] Salary components with a formula, structures and revisions (Y-2).
- [ ] Regular run, then statutory presets (PF, ESI, PT, LWF, gratuity, bonus) as dated rule data (Y-1).
- [ ] TDS, payslips, payment files, loans and arrears.
- [ ] T-220 Post one payroll journal into Accounting to component payable ledgers, by event (Y-3).

**Done when:** a locked run cannot change, and the salary payable ledger equals the payslips.

## 4. Clean-up: no hard-coded values

Every limit, rate, rounding mode, bucket, prefix and ledger mapping lives in config, tenant settings or dated rule data, never inline. The rule is in `CLAUDE.md`. Remaining items:

- [x] R-1 to R-3 tax (step 6). [x] R-4, R-10, R-11 accounting settings and presets (step 2).
- [ ] R-5 party code prefix from a numbering series. [x] R-6 ageing buckets. [ ] R-7 minimum reason length. R-8 period history paging.
- [ ] R-9 event relay limits and timings into config. R-12 picker sizes. R-13 remaining inline numbers.
- [ ] R-14 lint rule for magic numbers, and a list of every setting, its source and default.

## 5. Ground rules

1. One schema per tenant. No `t{tenantId}_` prefixes.
2. Money is `bigint` minor units plus a 3-letter currency, through `core/money` only.
3. Posted entries never change; corrections are reversals.
4. Tax and statutory rates are dated, insert-only rule data, marked `verified: false` until an adviser signs off.
5. One feature key per module, off by default, with its own permissions.
6. Modules talk through events or the other module's public `index.ts`.
7. Every write has a validated DTO. Money changes are audited. Amounts and personal data never go in audit text.
8. Generators first; hand-write only domain logic.
9. One task per PR, behind its flag, with unit tests on the calculations.
10. Before each phase, show the module list, schema and commands, and wait for approval. Approval of one phase does not cover the next.
11. No hard-coded values (section 4).

## 6. Decisions that are hard to undo

1. Posted vouchers are immutable in the database.
2. One base currency per tenant, locked after the first posting. Multi-currency is out of scope for T-170 to T-181.
3. Each party has its own sub-ledger (vouchers have no party column). Changing this means adding `party_id` to voucher lines and re-pointing every report.
4. Migrations are recorded by file name per tenant, so an applied file never changes.
5. Reversal is admin only; members can post.
6. Audit is written after commit; the outbox event is the record that commits with the voucher.

## 6b. ADRs behind this plan

Full index: `docs/adr/README.md`; progress report: `docs/adr/PROGRESS.md`. CLAUDE.md rule: write an ADR (`skills/write-adr`) before changing a boundary. IDs are the ADR file numbers.

**Binding for every step**

| ADR | Decision | Used by |
|---|---|---|
| 0004 Tenancy | Schema per tenant, no prefixed tables | all |
| 0006 Data access, 0005 Identifier safety | `withTenantDb()`, builders only | all |
| 0007, 0008, 0086 Tenant DDL and migrations | Applied file never changes; fresh tenants get module migrations | every migration |
| 0009 Module enablement | Own feature key, off by default | all modules |
| 0012 Validation, 0043 Error mapping | DTOs; 23505 to 409, 23514 to 400 | all writes |
| 0016 Money | Integer minor units plus currency | steps 3 to 9, 13 |
| 0017 Rules as data | Dated, versioned, `verified: false` presets | steps 2, 5, 6, 13; R-1 to R-14 |
| 0018 Numbering | Gapless series, no database sequence | steps 2, 3, 9 |
| 0019 Immutability | Posted records never change; reversal only | steps 3, 4, 5, 10 |
| 0024 Audit, 0026 Privacy, 0044 PII | Audit after commit; PII never in logs or audit values | all |
| 0014 Jobs, 0041 Bulk in worker | CSV import and export only in the worker | P-5, B-5, I-14, H-6 |
| 0040 List envelope, 0042 Contracts, 0038 Generator first, 0039 Feature gating | Shared conventions | all |

**Per area**

| Area | ADRs | Status |
|---|---|---|
| Accounting | 0032 Accounting, 0031 Tax, 0013 Events | accepted |
| Accounting, awaiting your acceptance | 0093 maker-checker, 0094 party tax id history and opening balance | proposed |
| Inventory and branches | 0089 branches in `core/org`, 0090 accounting and inventory linked through ports, 0091 nullable `branch_id` on vouchers, 0092 limiting a user to some branches | accepted |
| HRMS and Payroll | 0034 Payroll, 0036 Shared workflow, 0037 Frontend | accepted |
| Marketing | 0066 to 0085 (MK-01 to MK-20); the earlier 0045 to 0064 copies are deferred | accepted |
| Later | 0033 Financing, 0035 Assets (step 11) | proposed, deferred |
| Not needed yet | 0015 Adapters, 0022 Admins, 0023 Custom domains | proposed, deferred |

**ADRs still to write, each before its work starts**

| New ADR | Decides | Before |
|---|---|---|
| Settings routes under periods permissions | Why `accounting:periods:*` governs party, system-ledger and ageing settings, and when to split a `settings` resource | next settings change |
| Retail billing posts to Accounting | Bill to voucher mapping, stock out, returns, walk-in party | step 9c |
| Stock valuation and costing | Weighted average first, FIFO later, negative stock policy | INV-3 |
| HSN, SAC and UQC masters | Location (accounting recommended), bulk import | INV-2 |
| Year-end close | Closing entries, opening roll-forward, reopening | step 10 |
| Statutory presets | How PF, ESI, PT and TDS packs are dated and verified | step 13 |
| Payroll to Accounting event | Event name, payload, one journal per run | T-220 |

## 7. Questions that still need an answer

1. Are the task documents T-170 to T-220 available? The numbering used here is assumed.
2. ~~Opening balances: any date, or only before the first voucher?~~ Built as: on or before the first non-opening voucher, one live opening per party.
3. HSN/SAC and UQC masters: in Accounting beside tax (recommended) or in Inventory?
4. Retire a rate (G-2): wanted?
5. Unique phone or email on a party? Not planned unless you say so.
6. Batch or lot tracking for stock: still deferred to a later version?
7. Recover `old/control`, `old/control copy` and `old/examples` from git history?
8. A food-cost flag on item categories (the old inventory groups had one)? Not planned unless you want a generic cost-class flag.
9. ~~Cost centres~~ built as specified, with no depth limit.
10. Retail: confirm step 9c, and which payment modes and whether returns are in the first release.

## 8. Left out on purpose (old-software behaviours not copied)

- Floating-point money, soft deletes of anything a voucher refers to, and editable opening journals.
- One ledger per employee, hard-coded statutory values and ledger group codes, plain-text national IDs and bank numbers.
- Editing a tax rate in place, tolerance bands on stock amounts, silent field hiding, flash-message warnings (replaced by `warnings[]`).
- The complete list is in `docs/plan-detail-2026-12.md`.
