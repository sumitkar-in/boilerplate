# Plan: Accounting first, then People and Payroll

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
| 11 | Fixed assets and loans | Built: assets finance core (ADR 0100) and loans module, two-way (ADR 0104). Open items listed in step 11 |
| 12 | People | Phase 1 done: profiles, identifiers, histories, multiple stints, CSV, screens (ADR 0105). Phase 2 (holidays, leave, shifts, punches) needs your approval |
| 13 | Payroll, posting one journal into Accounting | Built: components, structures, India rule pack, runs, TDS, PT, payslip PDF, bank file, loan recovery, correction runs, web screens (ADR 0106, proposed). Open items listed in step 13 |
| - | Clean-up: remove hard-coded values (R-1 to R-14) | All done except R-12 and R-13 (about 390 `no-magic-numbers` warnings) |

CRM (leads, deals, accounts) is finished and already creates customer parties in Accounting.

## 2. Next moves, in this order

Built so far: steps 1 to 10, 12 (phase 1) and 13, the loans module, assets finance, retail in simplified form, and the inventory lot work. Nothing below is built until you confirm its spec.

1. **People phase 2** (needs your approval of module list, schema and commands): holidays, leave types and balances, shifts and rosters, punches or attendance, regularisation, self-service profile. Unpaid days then come from leave and attendance instead of being typed per run, and overtime feeds payroll.
2. **Payroll follow-ups** (inside the approved phase):
   - Accept ADR 0106 (and 0104, 0105) after an adviser checks the India rule pack: PF, ESI, PT slabs for West Bengal, LWF, TDS slabs.
   - Statutory returns and challans: PF ECR, ESI, PT and TDS (Form 24Q) files.
   - Full and final settlement for an exit: leave encashment, gratuity, notice recovery.
   - Reimbursements, bonus runs and off-cycle payments; payslip email; bank file layouts for named banks (today a generic CSV).
   - A browser check of the payroll screens (the picker and run summary are built).
   - Extra states for professional tax beyond West Bengal; LWF per state.
3. **Loans follow-ups**: loan documents and collateral, rate revision split across an accrual period, accrual settings screen, loans reports and CSV; decide the direction of deposits taken from customers; a recovery report for employee loans.
4. **Retail and inventory gaps**: partial returns, discounts, loyalty, walk-in party, k6 and Grafana for retail; lot costing for a lot sold at the counter needs an e2e test; remaining PDF prints (ledger, day book, ageing, cash flow, audit trail) and worker rendering.
5. **Tax masters**: T-178 PR 4 (k6, golden fixtures, docs), G-2 to G-5 (retire a rate, HSN, SAC and UQC masters with bulk import).
6. **Remaining clean-up**: R-12 picker sizes, R-13 inline numbers; then make R-14 an error. `pnpm audit` is clean after the `cron` and `gsap` dependencies.
7. **Ui-common**: load-more for the period history page (R-8). (The loans and payroll `ListPage` copies now wrap `ServerListPage`.)
8. **Test gaps**: payment-file worker job end to end, people CSV worker, payroll screens in a browser.

**Done when:** the new year opens with balances equal to last year's closing balance sheet.

### Step 11. Fixed assets and loans (later)
- [x] Assets finance core (ADR 0100): categories with a depreciation profile, register, capitalise, depreciation run posting through Accounting (straight line and written down value), disposal with gain or loss, summary by category, web screens. Tagging, RFID, custody, maintenance, audits, consumables and licences stay open.
- [x] Loans work both ways: borrowed from a bank or the market (`loan_taken`, `mortgage`), lent to employees (`loan_given`, linked to the employee by `employeeId`); the counterparty type is checked against the kind.
- [x] Loans, mortgages and deposits (ADR 0104, proposed): one `loans` module with products, accounts, schedules (equal instalments, flat, interest only), disbursal, repayment with penalty, prepayment with a rebuilt schedule, dated rate revisions, and monthly accrual posting through Accounting. Web screens, k6 scenario and Grafana dashboard included. Deposits are treated as placed by us (an asset). Open: loan documents and collateral records, rate revision applying mid-period, accrual config screen, loans reports, CSV.

### Step 12. People (extends `employees` and `departments`)
- [x] H-1 Core fields, employee code from numbering, joining and leaving dates (ADR 0105, proposed; module `people`, migration `0001`, role grants `0020`).
- [x] H-2, H-3 Identifiers and bank details, masked, hidden from users without `people:identifiers:read`. Formats are dated rule data (India defaults, unverified).
- [x] H-4, H-5 Employment history (join, leave, rehire linked through the tax id, duplicate warning) and payroll-status history, read by Payroll through `IdentifiersService.payrollStatusFor`.
- [x] People web: Employees and Departments are tabs of People; with `people` on, the standalone entries are hidden.
- [x] Renamed HRMS to People: feature key `people`, permissions `people:*`, routes `/people`, ADR 0105 `pe-01` (table prefix stays `hr_`). Multiple entry and exit: `hr_stints`, `POST people/profiles/:id/rejoin`, one profile and code across stints, `activeDays` for payroll proration.
- [x] H-6 Filters (type, status, joining range) and CSV import and export in the worker (identifiers are never in the CSV). Web screens, k6 and Grafana done.
- [ ] Then holidays, leave, shifts, punches, regularisation, self-service profile (second People phase). Open in H: statutory thresholds (Y-1) are stored but nothing reads them until Payroll has salary to compare; CSV worker has no e2e test.

### Step 13. Payroll
- [x] Salary components with a formula, structures and revisions (Y-2).
- [x] Regular run, then statutory presets (PF, ESI, PT by state with West Bengal seeded, LWF, gratuity, bonus) as dated rule data (Y-1). Threshold warnings: PF wage ceiling, ESI eligibility, bonus eligibility, negative net.
- [x] TDS (annualised projection, new and old regime) and arrears and recoveries.
- [x] Payslip PDFs, bank payment file (worker), web screens, automatic loan recovery from salary, supplementary (correction) runs.
- [x] T-220 Post one payroll journal into Accounting to component payable ledgers, by event (Y-3).
- [x] Correction runs: a supplementary run carries only the difference from what the month already paid (negative amounts flip the journal sides; `voucherDate` can post in a later period). Loan recovery: instalments due on employee loans are withheld into a clearing ledger and repaid through the loans module after approval; a run cannot be locked until all are repaid.
- [x] Structure component picker (checkboxes from the active components) and a run summary: totals by component with a tie-out (components, payslips and run net must agree), on the run page and at `GET payroll/runs/:id/summary`.
- [ ] Open: statutory returns and challans (PF ECR, ESI, PT, 24Q: each needs the official file layout), full and final settlement (needs leave balances from People phase 2), reimbursements and off-cycle runs, payslip email, named-bank file layouts (needs the bank's spec), leave and attendance input (People phase 2). More PT states are added as dated rule data with `POST payroll/rules` (key `pt.<STATE>`); only West Bengal is seeded, and every preset stays unverified until an adviser signs off.

**Done when:** a locked run cannot change, and the salary payable ledger equals the payslips.

## 4. Clean-up: no hard-coded values

Every limit, rate, rounding mode, bucket, prefix and ledger mapping lives in config, tenant settings or dated rule data, never inline. The rule is in `CLAUDE.md`. Remaining items:

- [x] R-1 to R-3 tax (step 6). [x] R-4, R-10, R-11 accounting settings and presets (step 2).
- [x] R-5 CRM party code prefix (`CRM_PARTY_CODE_PREFIX`; kept deterministic per account so a retry cannot make a second party, so not a numbering series). [x] R-6 ageing buckets. [x] R-7 minimum reason length (`REASON_MIN_LENGTH`). [x] R-8 period history paged through `limit` and `offset` with `historyTotal`.
- [x] R-9 event relay limits and timings into config (`EVENTS_*`). [ ] R-12 picker sizes. [ ] R-13 remaining inline numbers (327 `no-magic-numbers` warnings list them).
- [x] R-14 `no-magic-numbers` as a warning on domain and service files, and `docs/best-practices/SETTINGS-REGISTRY.md`. It becomes an error once R-12 and R-13 are done.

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
| People and Payroll | 0034 Payroll, 0036 Shared workflow, 0037 Frontend | accepted |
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
