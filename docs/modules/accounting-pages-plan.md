# Accounting: page-by-page implementation plan

Plan for the 40-page Accounting functional specification, measured against the code as of 2026-12-25 (branch `feat/hrms`). Implementation notes: `accounting-module.md` (its status table is stale: it still says T-178 to T-181 are not started). Functional spec: `ACCOUNTING.md`.

Statuses come from a code survey (routes, endpoints, DTOs, migrations, ADRs, searches), not from running the screens. "Gap" means not found. Confirm the gap when you start its PR.

**Status:** `Built` usable, small gaps · `Partial` core exists, listed gaps · `Missing` no page or engine · `Elsewhere` another module owns it.
**Paths:** `A` = `apps/api/src/modules/accounting`, `W` = `apps/web/src/modules/accounting`. Routes are under `/accounting`.

## 1. Summary

Most of the ledger core already exists. The work is mainly a voucher draft and approval layer, registers and exports, a dashboard, and a few new areas (petty cash, income, recurring, budgets, integration settings).

| # | Page | Status | Route today | Priority | PRs |
|---|---|---|---|---|---|
| 1 | Dashboard | Missing | - | P0 | D-1, D-2 |
| 2 | Chart of Accounts | Partial | `chart` | P0 | COA-1, COA-2 |
| 3 | Account Groups | Partial | `chart` (modal) | P0 | COA-3 |
| 4 | General Ledger | Partial | `ledger` | P0 | GL-1 |
| 5 | Journal Entries | Partial | `vouchers` | P0 | F-1, F-2, JV-1 |
| 6 | Voucher Management | Partial | `vouchers`, `day-book` | P0 | VM-1 |
| 7 | Trial Balance | Partial | `trial-balance` | P0 | TB-1 |
| 8 | Sales Register | Partial | `gst-returns` | P0 | REG-1 |
| 9 | Purchase Register | Partial | `gst-returns`, `documents` | P0 | REG-1, PUR-1 |
| 10 | Credit Notes | Partial | `documents` | P0 | CN-1 |
| 11 | Debit Notes | Partial | `documents` | P0 | CN-1 |
| 12 | Accounts Receivable | Partial | `bills`, `settlements` | P0 | AR-1, AR-2 |
| 13 | Accounts Payable | Partial | `bills`, `settlements` | P0 | AP-1 |
| 14 | Ageing | Partial | `ageing` | P0 | AG-1 |
| 15 | Cash & Bank Accounts | Partial | `bank-accounts` | P0 | BNK-1 |
| 16 | Cash Book | Partial | `cash-book` | P0 | BK-1 |
| 17 | Bank Book | Partial | `bank-book` | P0 | BK-1 |
| 18 | Bank Reconciliation | Partial | `reconciliation` | P0 | REC-1 |
| 19 | Petty Cash | Missing | - | P2 | PC-1 |
| 20 | Expenses | Partial | `documents` | P1 | EXP-1 |
| 21 | Income | Missing | - | P1 | INC-1 |
| 22 | Recurring Transactions | Missing (sales invoices only, in Sales) | - | P1 | RCR-1 |
| 23 | GST | Partial | `tax`, `gst-returns`, `einvoices` | P1 | GST-1 to GST-3 |
| 24 | TDS | Partial | `withholding` | P1 | WHT-1 to WHT-3 |
| 25 | TCS | Partial | `withholding` | P1 | WHT-1 to WHT-3 |
| 26 | Tax Reports | Partial | `gst-returns` | P1 | TXR-1 |
| 27 | Fixed Assets | Elsewhere (`assets`) | `/assets` | P1 | FA-1 |
| 28 | Depreciation | Elsewhere (`assets`) | `/assets` | P1 | DEP-1 |
| 29 | Cost Centres | Partial | `cost-centres` | P2 | CC-1 |
| 30 | Budgets | Missing | - | P2 | BUD-1, BUD-2 |
| 31 | Loans & Advances | Elsewhere (`loans`, `retail`) | `/loans` | P2 | LA-1 |
| 32 | Profit & Loss | Partial | `profit-loss` | P1 | FS-1 |
| 33 | Balance Sheet | Partial | `balance-sheet` | P1 | FS-2 |
| 34 | Cash Flow | Partial (indirect) | `cash-flow` | P1 | FS-3 |
| 35 | Financial Reports | Missing (reports exist) | - | P1 | RPT-1, RPT-2 |
| 36 | Approval Centre | Partial (`core/approvals`) | - | **P0** | F-2, APR-1 |
| 37 | Audit Logs | Elsewhere (`core/audit`) | tenant settings | P2 | AUD-1 |
| 38 | Financial Year | Partial | `periods` | P2 | FY-1 |
| 39 | Accounting Settings | Partial | `settings`, `periods`, `voucher-types` | P2 | SET-1 |
| 40 | Integration Settings | Missing | - | P2 | INT-1, INT-2 |

The spec's sidebar omits Account Groups and Integration Settings (pages 3 and 40). It also has no entry for the existing `parties`, `branches`, `companies` and `einvoices` pages. F-0 places all of them.

## 2. Design decisions that change the spec

These follow from rules already enforced in the code. Each has a recommendation; confirm them before the phase that needs it.

| # | Spec asks | Current design | Recommendation |
|---|---|---|---|
| D1 | Draft, edit, approve, cancel vouchers | `ac_vouchers` and lines are append-only (database triggers) | New mutable table `ac_voucher_drafts`. Approval posts it through `PostingService`. The number is issued at posting, so cancelled drafts leave no gap. Posted vouchers are only reversed. ADR needed. |
| D2 | Merge accounts | Posted lines cannot move | "Merge" posts a transfer journal for the balance and deactivates the source ledger. History stays on the source. |
| D3 | Parent account | Hierarchy is in groups; ledgers are leaves | Keep. "Parent account" means the group. |
| D4 | Department and project dimensions | Only branch and cost centre | Model departments and projects as cost-centre trees. Add real dimensions only if a line needs department **and** project **and** centre at once (then ADR first). |
| D5 | Full bank account number | Only last four digits are stored (ADR 0096) | Keep. |
| D6 | Multi-currency, consolidation | One base currency per tenant, database enforced | Defer (P2 Enterprise). Needs its own ADR. Multi-company already exists (`companies`, ADR 0125); check which reports are company-aware before FS-2. |
| D7 | Fixed assets, depreciation, loans pages | Owned by `assets` and `loans` (ADR 0100, 0104) | No duplicate tables. Accounting links to those pages and shows their postings. |
| D8 | Excel import and export | CSV in the BullMQ worker | Keep CSV first. XLSX is one shared step (F-5) used by every page. |
| D9 | Reports from posted entries | Already true for ledger reports | Registers and dashboard read `ac_*` tables and tax documents only, never retail or sales tables. |
| D10 | Purchase orders, three-way match | GRNs exist in Retail; no purchase order found | PO belongs to Retail or Inventory. Accounting only shows the match result. |

## 3. Shared foundations

Build these first. Pages below depend on them.

| PR | Scope | Notes |
|---|---|---|
| F-0 | Sidebar sections as in the spec | `W/components/AccountingNav.tsx` groups only. Hide links to disabled modules. |
| F-1 | Voucher drafts (D1) | `0036_voucher_drafts.sql`: kind, payload (jsonb, validated by the posting DTOs), status `draft/submitted/rejected/posted/cancelled`, `voucher_id`, `approval_request_id`, created_by. Post with idempotency key = draft id. |
| F-2 | Approval wiring | Register accounting subjects with `core/approvals` (`submit`, `decide`, `inbox` exist; chains have conditions and escalation). Tenant setting per subject: approval required or not, default off. Maker is never checker. |
| F-3 | Attachments and notes | One `ac_attachments` table (subject type, subject id, storage key) over `core/storage`; size and type limits from config. Follow `assets/attachments.service.ts`. Activity timeline reads the audit trail by entity. |
| F-4 | Exports | Add resources to `A/jobs/csv-sources.ts` for each list and report; PDF through `core/pdf`; print from the PDF. |
| F-5 | XLSX import and export | Shared writer and reader in the worker. New dependency: run `pnpm audit`. |
| F-6 | List standards | Server search, filter, sort, page and column manager via `AdvancedDataTable`. Saved views and bulk actions are gaps: put them in `ui-common` once. |

`F-1` command (before the migration is applied to any tenant, hand-edit: `voucherDate` to `date`, `totalMinor` to `bigint`, `currency` to `char(3)`, `payload` to `jsonb`):

```bash
pnpm generate:model --module=accounting --prefix=ac --model=voucher-draft --fields=kind:string,status:string,voucherDate:date,totalMinor:number,currency:string,branchId:uuid?,payload:text,createdBy:uuid,voucherId:uuid?,approvalRequestId:uuid?,failureReason:text? --migration=0036_voucher_drafts.sql
```

Other new tables (assign `00NN` when the PR starts):

```bash
pnpm generate:entity --module=accounting --name=attachment   # entity only: the generated CRUD would accept a client-supplied storage key
pnpm generate:model --module=accounting --prefix=ac --model=recurring-template --fields=kind:string,frequency:string,startDate:date,endDate:date,nextRunDate:date,autoPost:boolean,status:string --migration=00NN_recurring.sql
pnpm generate:model --module=accounting --prefix=ac --model=recurring-run --fields=templateId:uuid,dueDate:date,status:string,voucherId:uuid?,error:text --migration=00NN_recurring_runs.sql
```

A template's payload is jsonb, added by hand before the migration is applied, as for drafts.

Rules for every new table below: confirm the spec first (`skills/code-generation`); next migration number is assigned when the PR starts; money columns are `bigint` plus `char(3)`, edited by hand after generation; new resources go into `ACCOUNTING_RESOURCES` with a core role migration; web pages in an existing module are written from the closest `page-view-*` skill (`generate:crud` creates a new module, so it does not apply).

## 4. Page plans

Each page lists **Built**, **Build** (remaining spec items) and **Done when** (acceptance test).

### A. Overview

**1. Dashboard** (`page-view-dashboard`, new route `dashboard`, becomes the index; resource `reports`)
- Built: the underlying report endpoints (P&L, balance sheet, cash flow, ageing, reconciliation).
- Build D-1 (API `GET reports/dashboard`, `reports:read`): revenue, expenses, gross and net profit, receivables, payables, cash, bank, GST payable and input credit, outstanding invoices, overdue, unreconciled lines; date range, fiscal year, company and branch filters; previous-period comparison. Series: revenue vs expense, monthly P&L, cash flow, income and expense by group, receivable vs payable, branch profit, collections.
- Build D-2 (web): KPI cards that open the matching list with the same filters, charts, quick create (journal, receipt, payment, expense), export, show/hide widgets per user. Pending approvals KPI arrives after F-2.
- Done when: every KPI equals the figure on its drill-down page, including under a branch-limited user (ADR 0092).

### B. Accounting and ledgers

**2. Chart of Accounts** (`page-view-table-list`, tree)
- Built: tree, search, group and ledger create/edit/delete, default chart install, system ledger protection, delete blocked once posted, ledger code, contra flag.
- Build COA-1: active flag, description, applicability flags (GST, TDS, cost centre, branch) and their enforcement in posting; current and opening balance columns (derived); Dr/Cr; view ledger link; duplicate; CSV export and import.
- Build COA-2: per-ledger opening balance (dated journal against the opening-balance ledger, like bank and party openings); merge as transfer plus deactivate (D2).
- Not built: per-ledger currency (D6). Default system accounts already exist in Settings.
- Done when: an inactive ledger takes no new posting but can still be reversed; import run twice creates nothing new.

**3. Account Groups**
- Built: custom and child groups, nature inherited, no delete while it has children or ledgers, cash flow class, default groups from the preset (check the preset against the spec's 12 names).
- Build COA-3: own tab; sort order and reorder; statement schedule mapping; show statement placement and normal balance (derived from nature, not editable).
- Done when: reorder changes statement order and no totals.

**4. General Ledger**
- Built: one ledger, date range, branch and cost centre filters, opening, running and closing balance across pages.
- Build GL-1: filters for voucher type, number, Dr/Cr, reference (filtered views show matching totals, running balance stays unfiltered); particulars (counter ledger); source document and attachment drill-down (F-3); reversed entries marked and toggleable; period comparison; CSV, XLSX, PDF, print.
- Deferred: department filter (D4). "Account reconciliation" is page 18 for banks and ageing tie-out for parties.
- Done when: page 2 running balance still continues from page 1 with filters applied.

### C. Vouchers and trial balance

**5. Journal Entries** (`page-view-document-editor`)
- Built: multi-line journal entry, balance validation, automatic number, narration, branch, cost centre splits, reversal API (admin), period locks.
- Build F-1, F-2, then JV-1: save draft, submit, approve, post, history; reference number, line description, attachments; duplicate; reverse button; bulk CSV import into drafts; enforce the backdating window (setting from SET-1, pulled into JV-1); recurring via RCR-1; per-line tax treatment (only through tax codes, so tax lines stay tied to ledgers).
- Deferred: project and department (D4).
- Done when: a draft changes no balance; approving twice posts once; a locked date is refused at posting.

**6. Voucher Management**
- Built: payment, receipt, contra, journal, sales, purchase, credit and debit note types; series with prefix and reset rules; voucher PDF from Day book; list and reverse APIs.
- Build VM-1 (`page-view-table-list`): voucher list with number, type, date, party, amount, status (draft states plus posted and reversed), created by, approved by; edit and cancel drafts; reverse; attachments; bulk export; audit history. Add `adjustment` and `opening` as journal-kind types in the voucher preset. Print template settings: title, footer, terms.
- Done when: posted rows offer only view, print and reverse.

**7. Trial Balance**
- Built: opening, period and closing debit and credit, balanced flag, branch filter, drill-down to ledger, PDF.
- Build TB-1: account code column check, group subtotals with expand, compare previous year, cost centre filter (state that unallocated lines make a centre view unbalanced), zero-balance toggle, CSV and XLSX.
- Done when: each new view still has equal debit and credit totals, except a cost centre view, which says it may not.

### D. Sales and purchase

**8 and 9. Sales and Purchase Registers** (two routes, one component)
- Built: `sales-register` and `purchase-register` reports with GSTIN filter and CSV export; purchase entry with per-vendor duplicate bill check.
- Build REG-1: own pages; verify columns against the spec and add the missing ones (CGST, SGST, IGST, cess, discount, paid, outstanding, due, ITC eligibility, PO reference, posting status); filters for date, party, branch; open the source document and its entries; actions for note creation and payment allocation.
- Build PUR-1: attach supplier invoice (F-3), link GRN and show match status (D10).
- Unposted invoice detection and POS reconciliation are **deferred to INT-2 (phase 6)**: the report must come from Retail and Sales through their exported services.
- REG-1 must also list vouchers that have tax lines but no tax document. The GST returns only count them (`excluded`); an accounting register cannot drop them.
- Done when: register totals equal the sales, purchase and tax ledger movements for the period.

**10 and 11. Credit and Debit Notes** (two routes)
- Built: sales and purchase return entry; Retail returns post their own notes.
- Build CN-1: register page; link to the original invoice or bill and cap by it (the tax document already stores `originalVoucherId` and Retail returns set it; the accounting return DTOs have no such field); reason (return, discount, rate difference, quality, quantity, price); GST reversal taken from the original rate; adjust against the bill or a future bill, or refund; approval (F-2); note series check; cancel by reversal; supplier refund tracking.
- Done when: notes against one invoice cannot exceed it and appear in the GST return for their own date.

### E. Receivables and payables

**12. Accounts Receivable** (`page-view-table-list`)
- Built: bill-wise open items, manual and oldest-first allocation, partial and advance, undo, credit limit warnings and credit days, party ledger.
- Build AR-1: customer-wise summary and invoice columns with overdue days; record receipt from the row; statement PDF; export.
- Build AR-2: write-off and bad-debt provision (journals through approval, ledger roles from settings); reminders through `notifications` (Retail has reminder services to compare); follow-up notes.
- Done when: open bills minus unapplied receipts equals the control balance.

**13. Accounts Payable**
- Built: same engine for vendors.
- Build AP-1: supplier summary, record payment, statements, export, due reminders, payment scheduling, bulk payment batch with approval and a bank upload file. No money is sent by the system.
- Done when: a payment batch cannot be approved by its maker, and vendor outstanding ties to the payable control balance.

**14. Ageing**
- Built: receivable and payable, as-of date, configurable buckets, party and branch.
- Build AG-1: invoice-wise view, drill-down to bills, export, compare two dates, send reminders (uses AR-2).
- Done when: invoice-wise totals equal the party-wise buckets for the same date.

### F. Cash and banking

**15. Cash and Bank Accounts**
- Built: multiple bank, OD, CC and wallet accounts with own ledger, IFSC, last four digits, opening voucher, allowed branches, deactivate.
- Build BNK-1: list cash ledgers beside banks with balances; bank branch name field; deposit, withdraw and transfer shortcuts (contra); default payment accounts; link to history and statement import.
- Done when: a member limited to a branch cannot post to an account not allowed there.

**16 and 17. Cash and Bank Books**
- Built: book view per cash or bank ledger with opening and running balance.
- Build BK-1: daily closing rows, receipts and payments split, cheque number and date on payment and receipt entry, statement comparison (link to page 18 with the same account and dates), export. Bank charges and interest are ordinary vouchers.
- Cash denomination, shortage or excess, cashier movement and daily close belong to Retail tills and shifts (ADR 0108). Show the posted result here.
- Cash reconciliation for non-retail tenants: count entry that posts the difference to a mapped ledger (part of PC-1).
- Done when: closing cash of one day equals opening of the next, and the book equals the ledger.

**18. Bank Reconciliation**
- Built: CSV statement import in worker with balance checks, candidate list, manual one-to-many match, undo, reconciliation report, statement history.
- Build REC-1: auto-match by amount, date window and reference (window is a setting; suggestions need confirmation when ambiguous); create a voucher from an unmatched line (charges, interest); duplicate detection report; unmatched report and export; XLSX upload (F-5).
- Done when: two equal amounts on the same day are suggested, never auto-matched.

**19. Petty Cash** (new)
- Route `petty-cash`; endpoints CRUD `petty-cash`, `POST :id/replenish`, `POST :id/count`; resource `petty-cash`; `page-view-table-list`.
- Build PC-1: `ac_petty_cash` (ledger, custodian user, float limit), allocation and replenishment as contra, expenses through EXP-1 drafts with receipts, approval, settlement, register and count reconciliation.
- `pnpm generate:model --module=accounting --prefix=ac --model=petty-cash --fields=name:string,custodianUserId:uuid,ledgerId:uuid,isActive:boolean --migration=00NN_petty_cash.sql`
- Done when: float minus expenses equals the ledger balance and the counted cash, or the difference is posted.

### G. Expenses and income

**20. Expenses**
- Built: paid-now or on-credit expense posting with tax, cost centre per item, branch.
- Build EXP-1: listing page, expense number (voucher number), category (a ledger, no new master), drafts, edit, approval, attachments, split lines, payment status from bills, reports.
- Employee reimbursements stay in Payroll adjustments.
- Done when: an unapproved expense changes no balance, and approval posts exactly once.

**21. Income**
- Route `income`; endpoints `GET` and `POST incomes` (via drafts); resource `vouchers`; `page-view-table-list` with a document form.
- Build INC-1: receipt or credit-sale entry without the sales invoice workflow (rent, interest, commission): category ledger, party, tax, receipt account, cost centre, branch, attachments, approval, register.
- Done when: an approved income posts one balanced voucher with its tax lines.

**22. Recurring Transactions** (new)
- Route `recurring`; endpoints CRUD `recurring`, `POST :id/pause`, `:id/resume`, `GET :id/runs`; resource `recurring`; `page-view-table-list`.
- Build RCR-1: `ac_recurring_templates` plus run log; journal, expense, income and payment; daily to yearly; start, end, next run; auto-post or draft; approval; pause and resume; history and failure alerts. Cron in the worker, idempotency key = template id plus due date (`skills/cron-jobs`). Recurring sales invoices stay in Sales; link to them.
- `pnpm generate:cron-job --module=accounting --name=recurring-transactions`
- Done when: running the sweep twice posts once; a locked period records a failure and retries later.

### H. Taxation

**23. GST** (sub-pages: dashboard, configuration, output, input, ITC, returns, payments, reports)
- Built: tax codes, dated rates, HSN and UQC masters, ledger map, blocked credit, reverse charge on documents, GSTIN selection, GSTR-1 and 3B data, registers, e-invoice, e-way bill entry.
- Build GST-1: dashboard (output, input, net, ITC available and used, reverse charge, return status) and sub-page layout.
- Build GST-2: GSTR-2B file import and match, partial ITC and reversal (needs a split tax line and a new migration), credit utilisation order as rule data.
- Build GST-3: GST payment and set-off voucher, interest and late fee, return status and reconciliation report.
- SEZ and export supplies, with tax or under a LUT, are built (`domain/supply.ts`). Verify in code before GST-2: exempt and nil reporting, UTGST, live GSP filing. A GSP adapter folder exists; filing stays on the portal.
- Done when: output less input tax equals the tax ledger balances for the period.

**24 and 25. TDS and TCS** (two routes over one engine)
- Built: dated sections with thresholds and ledgers, preset install (`verified: false`), deduction or collection on invoices, entry list.
- Build WHT-1: PAN capture and validation on parties (PII), applicability by payee type, deduction at payment as well as at invoice, lower or nil certificate, receivable ledger.
- Build WHT-2: challan records and payment posting, interest and late fee, reconciliation.
- Build WHT-3: return data export and certificate tracking.
- Form names: the spec's 26Q, 27Q and 16A are Income-tax Act 1961 names. Secondary sources give these for tax year 2026-27 onward: 26Q → 140, 27Q → 144, 16A → 131, TCS 27EQ → 143. Old names still apply to periods up to March 2026. Keep them as dated rule data and have an adviser confirm, along with section references. Sources (not opened, search summary only): [Income Tax Department form navigator](https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-06/Navigator%201.pdf), [Business Today](https://www.businesstoday.in/amp/personal-finance/tax/story/itr-2026-filing-tdstcs-return-for-q1-new-forms-section-codes-and-july-31-deadline-explained-543775-2026-07-18), [ClearTax](https://cleartax.in/s/tds-and-tcs-changes-from-april-2026), [Zoho Books](https://www.zoho.com/books/academy/in/taxes-and-compliance/income-tax-act-tds-tcs-updates-india.html).
- Done when: a payment after an invoice deduction does not deduct twice, and challans tie to the payable ledger (both TDS and TCS).

**26. Tax Reports**
- Built: GSTR-1, GSTR-3B, sales and purchase registers with CSV.
- Build TXR-1: report hub with GST summary, ITC, output tax, reverse charge, HSN summary, TDS and TCS summaries, liability, payment register, reconciliation, period comparison, audit listing; CSV, XLSX, PDF.
- Done when: each report total ties to the tax ledgers.

### I. Financial management

**27. Fixed Assets** (`assets` module)
- Built: register, categories, sub-categories, locations, custody history, attachments, capitalise, disposal with gain or loss, summary report, PDF.
- Build FA-1: nav link; verify the listing shows cost, accumulated depreciation and book value; add transfer, maintenance, impairment, revaluation and register export inside `assets`. Sale and write-off are disposals (verify both are labelled).
- Done when: book value equals cost less accumulated depreciation and ties to the ledgers.

**28. Depreciation** (`assets`)
- Built: straight line and written-down value, life, residual share, start date, runs through a date, one journal per branch, append-only.
- Build DEP-1: preview before run, approval (F-2 subject), per-asset schedule, accumulated depreciation and book value reports, run reversal (runs only go forward today, so design this first).
- Done when: preview equals the posted run.

**29. Cost Centres**
- Built: tree (use for groups, departments, branches, projects, employees), line splits, natures setting, P&L by centre, CSV.
- Build CC-1: allocation rules (percentage templates applied at entry), shared cost allocation journal, cost centre ledger, default centre per ledger. Budgets and actual vs budget come from BUD-2. A posted unallocated line cannot be allocated later (ADR 0095).
- Done when: allocation templates add up to the line exactly.

**30. Budgets** (new, `page-view-table-list` plus editor)
- Route `budgets`; endpoints CRUD `budgets` and lines, `POST :id/submit`, `:id/revise`, `GET reports/budget-variance`; resource `budgets`.
- Build BUD-1: `ac_budgets` (fiscal year, version, status) and `ac_budget_lines` (ledger, cost centre?, branch?, period, amount); annual, quarterly, monthly; income, expense and capital; approval; revisions as new versions.
- Build BUD-2: actual vs budget, variance, utilisation, overspend alerts (threshold setting), reports. Alerts warn and do not block.
- `pnpm generate:model --module=accounting --prefix=ac --model=budget --fields=name:string,fiscalYearStart:date,version:number,status:string --migration=00NN_budgets.sql`
- `pnpm generate:model --module=accounting --prefix=ac --model=budget-line --fields=budgetId:uuid,ledgerId:uuid,costCentreId:uuid?,branchId:uuid?,periodStart:date,amountMinor:number,currency:string --migration=00NN_budget_lines.sql` (then change `amountMinor` to `bigint`, `currency` to `char(3)`)
- Done when: actual equals the ledger movement for the same filters.

**31. Loans and Advances**
- Built: loans both borrowed (bank, market) and lent (employee), products, accounts, schedules, accrual, rate revision, penalties, postings (`loans`); retail advances; party advances through allocation.
- Build LA-1: nav links; advances view over party ledgers (customer, supplier, deposits) with adjust, refund, ageing and ledger. Employee advances stay with Payroll. Verify prepayment and closure in `loans`.
- Done when: loan outstanding and advance balances tie to their ledgers.

### J. Statements and reports

**32. Profit and Loss**
- Built: group-tree P&L, branch and cost centre, drill-down, PDF, year-close aware.
- Build FS-1: sectioned layout (revenue, COGS, gross profit, operating expense lines, operating profit, other income, finance cost, tax, net) driven by the group schedule mapping from COA-3; monthly, quarterly, annual columns; comparison; CSV and XLSX. The budget vs actual column is added by BUD-2.
- Done when: section totals equal the net profit of today's report.

**33. Balance Sheet**
- Built: as-on date, comparison columns, branch filter, drill-down, PDF.
- Build FS-2: schedule presentation (COA-3), previous-year preset, company-wise view, XLSX. Consolidation deferred (D6).
- Done when: assets equal liabilities plus equity in every column.

**34. Cash Flow**
- Built: indirect method, classes per group.
- Build FS-3: direct method, month, quarter and year columns, comparison, opening and closing cash check, export and print. Forecast is a separate later item (open bills, loans and recurring templates).
- Done when: opening cash plus net flow equals closing cash, and direct equals indirect.

**35. Financial Reports** (new directory)
- Route `reports`; no new write endpoints in RPT-1; resource `reports`; `page-view-cards`.
- Build RPT-1: searchable, categorised list of every report in the spec linking to its page. Missing reports to add: journal, payment and receipt registers (Day book filtered by type), expense, income, budget variance, branch profitability, financial ratios. Inventory valuation links to Inventory.
- Build RPT-2: saved views, grouping, column choice, scheduled email. Compare `bpql` and the Retail saved and scheduled reports first and reuse, do not add a third builder.
- Done when: every spec report is listed and opens, or is marked as not built.

### K. Administration

**36. Approval Centre** (`page-view-table-list`)
- Built: `core/approvals` (chains, conditions, steps, inbox, decide, escalation, reminders); period lock maker-checker.
- Build F-2 then APR-1: accounting view of pending items (journal, payment, receipt, expense, purchase bill, credit and debit note, asset purchase and disposal, budget, write-off, adjustment); amount, branch and department conditions; comments, history. Verify return-for-correction and delegation in core; add there if absent.
- Done when: a requester never sees an approve action on their own item.

**37. Audit Logs**
- Built: tenant audit trail (user, action, entity, outcome, hash chain), export, login history with sessions.
- Build AUD-1: accounting-filtered view. Gaps in core: before and after values (mask PII, no free text), IP on audit rows, refused delete attempts. Each needs a core change and a privacy check.
- Done when: no PII appears in any stored or exported value.

**38. Financial Year**
- Built: fiscal start month, date-range and through-date locks with approval, year close with retained earnings, reopen with reason.
- Build FY-1: year list with start and end, monthly and quarterly lock buttons, pre-close checks (drafts, unreconciled lines, unbalanced), opening balance verification, comparison link, audit view.
- Done when: a close is refused while drafts exist for the year.

**39. Accounting Settings** (`page-view-settings`)
- Built: base currency, system ledger roles, party control accounts, ageing edges, branch access, voucher types and series, tax ledger map.
- Build SET-1: default sales, purchase, cash, bank and GST/TDS accounts; default branch; negative balance rule; per-subject approval switches; reversal permission. Date and number format come from tenant settings. Recognition basis stays accrual (cash basis needs an ADR).
- Done when: each setting changes behaviour in an e2e test and members cannot change it.

**40. Integration Settings** (new)
- Route `integrations`; endpoints `GET integrations/status`, `GET integrations/failed-events`, `POST integrations/failed-events/:id/retry`; resource `integrations`; `page-view-settings`.
- Built: cross-module posting through `PostingService`, outbox with retry and dead-letter, payment and GSP adapter ports.
- Build INT-1: status page per source module with mapped ledgers and missing set-up.
- Build INT-2: failed event queue with retry, posting log, unposted document report.
- Later, each with its own ADR and sign-off: inbound API keys and webhooks (new public routes), bank feeds, Tally export.
- Done when: a retried failed event posts exactly once.

## 5. Common features (spec section 3)

| Feature | State | Where it is built |
|---|---|---|
| Search, filters, sort, pagination | Built on lists through the shared list envelope | keep |
| Column settings | `ColumnManagerModal` in `ui-common`; verify per page | F-6 |
| Saved views, bulk actions | Gap | F-6 |
| Import, export | CSV in worker for some resources | F-4, F-5 |
| Print | PDF for vouchers, bills, statements | F-4 |
| Attachments, comments, activity | Gap | F-3 |
| Approvals | Engine built, not wired | F-2 |
| Notifications | `notifications` module; WhatsApp not wired for accounting | AR-2; WhatsApp later |
| Permissions, audit | Built | extend per new resource |

## 6. Integrations (spec section 4)

| Source | Today | Remaining |
|---|---|---|
| CRM | Lead conversion creates the customer party | - |
| Sales | Uses accounting parties; recurring invoices | verify invoice posting path end to end |
| Inventory | Stock journals post | - |
| Retail | Bills, returns, payments and purchases post atomically | unposted report (INT-2) |
| Assets | Depreciation and disposal post; cost arrives by purchase voucher | - |
| Loans | Lifecycle events post | - |
| People / Payroll | Payroll run posts | owned by the Payroll plan |

Posting is mostly a direct call to `PostingService` inside the source module's transaction, not an event. Keep it: it is atomic.

The spec's ₹11,800 retail example (Dr cash, Cr sales ₹10,000, Cr output tax ₹1,800) is how Retail billing posts today (ADR 0101), with one output ledger per tax component.

## 7. The ten ledger rules (spec section 5)

| Rule | State |
|---|---|
| 1 Balanced, 2 unique id and number, 4 no delete, 5 reversal, 6 source reference, 10 reports from postings | Built (6 is optional for manual vouchers) |
| 3 Drafts do not touch the ledger | Holds; drafts arrive with F-1 as a separate table |
| 7 Dimensions | Branch and cost centre built; company via ADR 0125; department and project: D4 |
| 8 Period lock and controlled reopen | Built |
| 9 Separate transaction, approval and audit histories | Transaction and audit built; approval history with F-2 |

## 8. Delivery order

One PR per ID, behind the `accounting` feature (risky paths also behind a release flag), with unit tests for pure calculations, `docs/modules/accounting-module.md` updated, and `pnpm lint && pnpm build && pnpm --filter api test` green. Layer order: contracts, migrations, API, web, worker. Each phase starts with its schema and generator commands for your confirmation.

| Phase | PRs | Exit check |
|---|---|---|
| 0 Foundations | F-0, F-1, F-2, F-3, F-4, F-5, F-6 | A journal goes draft → approve → post with an attachment |
| 1 Ledger core (P0) | COA-1 to 3, GL-1, JV-1, VM-1, TB-1, D-1, D-2, APR-1 | Dashboard ties to reports |
| 2 Sales, purchase, AR, AP (P0) | REG-1, PUR-1, CN-1, AR-1, AR-2, AP-1, AG-1 | Registers and ageing tie to control ledgers |
| 3 Banking (P0) | BNK-1, BK-1, REC-1 | A month reconciles to the statement |
| 4 Tax (P1) | GST-1 to 3, WHT-1 to 3, TXR-1 | Returns tie to tax ledgers; adviser sign-off recorded |
| 5 Statements and operations (P1) | FS-1 to 3, EXP-1, INC-1, RCR-1, FA-1, DEP-1, RPT-1 | Statements balance with comparisons |
| 6 Management and admin (P2) | CC-1, BUD-1, BUD-2, PC-1, LA-1, RPT-2, FY-1, SET-1, AUD-1, INT-1, INT-2 | Budget vs actual matches the ledger |
| Later | Multi-currency, consolidation, direct filing, bank feeds, Tally, public API | ADR each |

For every new page group also add a k6 scenario and Grafana panels (`generate:k6-scenario`, `generate:grafana-dashboard`), and a tenant-isolation e2e for every new table (`skills/write-isolation-test`). `FA-1`, `DEP-1` and `LA-1` change other modules and follow those modules' feature keys.

## 9. Decisions to confirm

1. D1 voucher drafts in a separate table (recommended: yes).
2. D4 departments and projects as cost-centre trees (recommended: yes).
3. Approvals moved from P2 to P0, because journals and vouchers need them (recommended: yes).
4. D7 assets and loans stay in their modules (recommended: yes).
5. D10 purchase orders: build in Retail or Inventory, or drop three-way matching for now (recommended: defer).
6. Page layouts: confirm the proposed `page-view-*` skill for each new page before it is built (`CLAUDE.md`).
7. Start with Phase 0?
