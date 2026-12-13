# Accounting Model — Accounting Types and Presentation Formats (`libs/ledger-core`, `packs/accounting`)

Jurisdiction-neutral. One double-entry core; **accounting profiles** (data) decide the chart-of-accounts model, statement layouts, fiscal calendar, numbering, document types and statutory report definitions. Tables are listed in PLAN.md §16.3; loans, mortgages and deposits in PLAN.md §16.6.

## 1. Accounting types the system supports

| Dimension | Options | Where configured |
|---|---|---|
| **Recognition basis** | `accrual` (default), `cash`, `modified-cash` (cash for income/expense, accrual for assets/liabilities) | company |
| **Framework profile** | `international-standards-full`, `international-standards-sme`, `local-gaap-<n>` (rule pack), `tax-basis`, `management` | company + rule pack |
| **COA model** | `group-tree` (nested groups with nature; ledgers under groups), `numbered-ranges` (1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue, 5xxx–9xxx expenses), `segmented` (natural account + dimensions: entity, department, cost centre, project, region) | company; models can coexist via mapping |
| **Statement layouts** | Balance sheet: `vertical` or `horizontal (T)`; ordering `liquidity-ascending` or `liquidity-descending`; current/non-current split on/off. Income statement: `by-nature` or `by-function`; optional **trading section** (gross profit with opening/closing stock); OCI section on/off. Cash flow: `direct` or `indirect`. Changes in equity. Notes schedules. | presentation profile |
| **Fiscal calendar** | any start month; 12 monthly periods; 13 periods; 4-4-5 / 4-5-4 / 5-4-4; 52/53-week (last weekday or nearest to month end); adjustment period 13/14 | company |
| **Multi-entity** | many companies per tenant; inter-company accounts; consolidation with eliminations and minority interest; translation (closing rate for BS, average for P&L, historical for equity → CTA) | consolidation group |
| **Currency** | base currency per company; transaction currency per document; reporting currency per group | company / group |
| **Inventory** | perpetual or periodic; valuation FIFO, weighted average (perpetual/periodic), standard cost with variances, specific identification, last-purchase (management only); LIFO only if a rule pack enables it (off by default) | company + item |
| **Depreciation** | book: straight-line, declining balance (rate or 1.5×/2×), sum-of-years-digits, units of production; tax: rule-pack tables (block/pool method, class-life tables, half-year/mid-quarter conventions, half-rate if used < N days) | asset + rule pack |
| **Revenue recognition** | point-in-time, over-time (straight-line by days), milestone; deferred-revenue schedules for subscriptions; contract asset/liability | product / contract |
| **Number & date format** | CLDR locale: digit grouping 3-3 or 2-3 (e.g. `12,34,567.89` vs `1,234,567.89`), decimal comma/point, calendar display, RTL | user + company |
| **Document types** | tax invoice, simplified invoice, commercial invoice, proforma, credit note, debit note, self-billed invoice, receipt, payment voucher, delivery note, goods receipt; mandatory fields per document type from rule pack | rule pack |

## 2. Core model (ledger-core)

- **Account nature**: `asset | liability | equity | income | expense` (+ `contra` flag). Normal balance derives from nature.
- **Ledger (account)** belongs to a group (group-tree) and/or has a number (numbered) and carries **dimension requirements** (cost centre required? project required?).
- **Voucher (journal entry)**: header + ≥ 2 lines; each line one-sided (debit xor credit), `BIGINT ≥ 0`, base-currency amounts plus optional transaction-currency amounts.
- **Invariants** balanced per voucher **and per currency when multi-currency lines exist** (FX difference line closes the gap); posted vouchers immutable; gapless numbering per series; single posting path; nightly TB verifier; period locks.
- **Sub-ledgers**: receivables, payables (bill-wise), inventory, fixed assets, payroll, tax. Each sub-ledger reconciles to its control account nightly.

## 3. Default chart templates (data in rule packs, names translatable)

**group-tree template** — primary groups by nature: Capital/Equity, Reserves & Retained Earnings, Long-term Borrowings, Current Liabilities (sub: Trade Payables, Duties & Taxes Payable, Provisions, Employee Payables), Non-current Assets (sub: Property, Plant & Equipment, Intangibles, Investments), Current Assets (sub: Inventory, Trade Receivables, Cash, Bank, Deposits, Loans & Advances, Tax Receivable), Suspense, Revenue (Sales; Other Operating Income), Direct Income, Indirect/Other Income, Cost of Sales (Purchases; Direct Expenses), Operating Expenses, Finance Costs, Depreciation & Amortisation, Income Tax Expense.

**numbered-ranges template** — 1000–1999 Assets, 2000–2999 Liabilities, 3000–3999 Equity, 4000–4999 Revenue, 5000–5999 Cost of Sales, 6000–7999 Operating Expenses, 8000–8999 Other Income/Expense, 9000–9999 Tax & Extraordinary.

**System ledgers** (created by profile, flagged `is_system`): Round-off, FX Gain/Loss (realised, unrealised), Suspense, Retained Earnings, Opening Balance Equity, Tax Payable per component, Tax Recoverable per component, Withholding Payable per section, Salary Payable, Inter-company per counterparty, Deferred Revenue, Deferred Tax Asset/Liability, Accumulated Depreciation per class.

## 4. Statements (builders in ledger-core)

All builders consume **report definitions** (data): ordered sections → lines → selectors (by group, nature, number range, tag) with sign rules and subtotals. This yields any layout without code changes.

```text
Trial balance:  per ledger opening, period Dr, period Cr, closing; Σ closing_signed = 0
Income statement (by nature):  Revenue − Cost of materials ± Change in inventories − Employee costs − D&A − Other expenses
                                = Operating profit ± Finance income/costs = PBT − Tax = PAT ± OCI
Income statement (by function): Revenue − Cost of sales = Gross profit − Distribution − Administrative ± Other = Operating profit …
Trading section (optional):     Gross profit = Sales + Direct income + Closing stock − Opening stock − Purchases − Direct expenses
Balance sheet:                  Assets = Liabilities + Equity (current-year result shown until year-end close)
Cash flow (indirect):           PAT + non-cash (D&A, provisions, unrealised FX) ± working-capital changes = CFO; CFI; CFF; Δcash ties to cash ledgers
Cash flow (direct):             receipts/payments classified by tag on cash/bank lines
```

Every figure drills down to vouchers. Comparative columns (prior period, prior year, budget) and multi-entity columns are generic.

## 5. Tax accounting

- **Indirect tax** ([TAX.md](TAX.md) A1/A2): tax lines post to component-specific payable/recoverable ledgers; reverse charge posts both sides; blocked credit is expensed; return computation reads `tx_lines` (not ledgers) and reconciles to ledgers.
- **Withholding** (A3): payment voucher posts `Dr expense / Cr payee (net) / Cr withholding payable`; deposit voucher clears payable.
- **Corporate income tax** (A6): computation sheet from accounting profit → adjustments (from tagged ledgers and depreciation differences) → taxable income → banded tax; posts current tax; deferred tax = Σ temporary differences × enacted rate (asset recognised subject to recoverability flag).

## 6. Statutory report framework

`report_definitions(code, kind enum(statement|return|register|schedule), version, effective_from, layout jsonb, queries jsonb)` shipped in rule packs: registers (sales/purchase/tax), returns (boxes), annual statements, audit trail export (standard audit-file style XML/CSV). Export formats via `ReportExportPort` (PDF, XLSX, CSV, XML).

## 7. Audit trail requirements (generic)

- Edit log for every master and voucher change (who, when, before, after), not disable-able.
- Deletion = cancellation with reason; numbering gaps impossible.
- Period lock and year close with approval; reopening audited.
- Export of the complete audit trail for a period.
- Retention floor from rule pack (`records.retentionYears`), overriding erasure requests for accounting records; personal fields anonymised instead.

## Period lock approval

Off by default. `PUT accounting/periods/approval` turns it on; turning it off raises a request. While on, the lock routes answer `{ pendingRequestId }`. `POST accounting/periods/requests/:id/approve|reject` need `accounting:periods:approve` and a different person from the requester; `cancel` is for the requester. See [ADR 0093](../adr/0093-ac-01-maker-checker-period-locks.md).

Party tax id history and opening balances: [ADR 0094](../adr/0094-ac-02-party-tax-id-history-and-opening-balance.md).

## Cost centres

`accounting:cost-centres:*`. Routes `accounting/cost-centres` (and `/settings` for the allowed natures). Voucher lines take `costCentres: [{ costCentreId, minor }]`; document items take `costCentreId`. `profit-loss` and `ledger` take `costCentreId`; `reports/by-cost-centre/profit-loss` is the pivot. CSV: `code,name,parentCode,isActive`. See [ADR 0095](../adr/0095-ac-03-cost-centres-as-line-allocations.md).

## Cash flow statement

`GET accounting/reports/cash-flow` (indirect method): profit, then the effect on cash of each balance sheet ledger's movement, by the class of its group, then cash at the start and end. Classes: `cash`, `operating`, `investing`, `financing`; a group without one follows its parent, else financing for equity and operating for the rest. Only an asset group can be cash, and income and expense groups take no class. `GET|PUT accounting/chart/cash-flow-classes` (`accounting:groups:read` / `update`). Defaults: `rules/presets/cash-flow-default.ts`, a planning default an adviser should confirm.

## Nightly verifier

The worker checks every active tenant with accounting on, on `ACCOUNTING_VERIFY_CRON` (default `0 2 * * *`): debits equal credits, each voucher balances and matches its header total, each bill matches its line, nothing is over-allocated, and each party control group equals the sum of the party ledgers (a manual ledger posted to inside Trade Receivables or Payables is reported). A mismatch logs an error and writes the audit action `accounting.verifier.failed` with ids only. It reads only and fixes nothing.

## Bank accounts

Masters > Bank accounts, `accounting:bank-accounts:*`. `accounting/bank-accounts` (CRUD) and `/:id/opening`. See [ADR 0096](../adr/0096-ac-04-bank-accounts-and-reconciliation.md).

## Bank reconciliation

Transactions > Bank reconciliation, `accounting:reconciliations:*`. `accounting/reconciliations/{statements/import, statements, lines, candidates, lines/:id/match, lines/:id/unmatch, report}`. CSV columns `date,description,reference,withdrawal,deposit` with dates as YYYY-MM-DD; imported in the worker. Statement = book - uncleared + not yet in books; the report shows any difference.
