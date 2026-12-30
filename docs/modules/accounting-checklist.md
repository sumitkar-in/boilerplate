# Accounting: checklist of done and pending

Status on 2026-12-25, for [accounting-pages-plan.md](accounting-pages-plan.md). Branch `feat/accounting-phase0`.

`[x]` done · `[~]` partly done · `[ ]` not started. "Pending" lists what the plan still asks for. Pending items of Phases 1 to 6 come from the plan's code survey and have not been rechecked since `main` moved on.

## Phase 0: foundations

- [x] **F-0** Menu grouped into the spec's sections
- [x] **F-1** Voucher drafts (ADR 0128)
- [x] **F-2** Voucher approval, for journal, payment, receipt and contra
- [x] **F-3** Attachments, comments and history on drafts and vouchers
- [x] **F-4** CSV, Excel and PDF export of reports, bills, voucher types, tax codes, bank accounts and drafts (chart export comes with COA-1, voucher list export with VM-1)
- [x] **F-5** Excel export and import
- [x] **F-6** Saved views (`core/saved-views`) and bulk actions, first used on the drafts list

## Phase 1: ledger core (P0)

- [x] **COA-1** Active flag, description, applicability flags, balance columns, duplicate, chart CSV (page 2). The GST and TDS flags are recorded only; posting does not enforce them
- [x] **COA-2** Opening balance per ledger, merge as transfer and deactivate (page 2). Merge needs all-branch access
- [x] **COA-3** Account groups tab, ordering, statement mapping (page 3): tab, ordering, schedule line, profit and loss section inherited from the parent group
- [x] **GL-1** General ledger (page 4): type, number or reference, Dr/Cr and reversed filters, other accounts, files and history, previous period, filtered export
- [x] **JV-1** Journal entries (page 5): reference, duplicate, bulk import into drafts, backdating window; reverse is on the voucher list
- [x] **VM-1** Voucher list (page 6): vouchers and drafts in one list, filters, export, history and files, print, reverse, adjustment and opening voucher types, print title, footer and terms
- [x] **TB-1** Trial balance (page 7): CSV, Excel, group subtotals, previous year, cost centre filter, zero balance toggle
- [x] **D-1** Dashboard figures, API (page 1) — headline figures, comparison, monthly series, gross profit, groups, branches and collections; GST is read from the GST overview
- [x] **D-2** Dashboard screen (page 1) — cards, links carrying filters, monthly chart, breakdown, GST to pay, quick create, CSV export and widget choice
- [x] **APR-1** Approval centre (page 36) — waiting vouchers, setting changes and lock requests in one view, history and comments for vouchers, amount, branch and department chain conditions, stand-in approvers (ADR 0142). Chains are set up through the API

## Phase 2: sales, purchase, receivables, payables (P0)

- [x] **REG-1** Sales and purchase register pages (pages 8, 9)
- [x] **PUR-1** Supplier invoice and goods-receipt match (page 9)
- [x] **CN-1** Credit and debit note register, link to the original invoice, approval (pages 10, 11) — register, link, reason and cap built; approval built
- [x] **AR-1** Customer summary, receipt from the row, statements (page 12)
- [x] **AR-2** Write-off, bad debt provision, reminders (page 12) — write-off with approval, provision by ageing bucket, staged reminders (off until set)
- [x] **AP-1** Supplier summary, payment batch with bank file (page 13) — batches with a second approver and a generic bank file
- [x] **AG-1** Invoice-wise ageing, drill-down, date comparison (page 14; export is done) — invoice view, drill-down, date comparison; reminders are with AR-2

## Phase 3: banking (P0)

- [x] **BNK-1** Cash beside bank balances, contra shortcuts, default accounts (page 15) — cash balances, contra shortcut, bank branch name, default accounts
- [x] **BK-1** Daily closing, cheque details, statement comparison (pages 16, 17) — daily closing and cheque details; statement comparison is the reconciliation page
- [x] **REC-1** Auto-match suggestions, voucher from a statement line, unmatched report (page 18) — suggestions, voucher from a line, unmatched export, repeated lines, XLSX upload

## Phase 4: tax (P1, needs an adviser's sign-off)

- [~] **GST-1** GST dashboard and sub-pages (page 23) — overview page with head-wise figures, set-off and filing status built and seen with a GSTIN set (no vouchers); adviser sign-off pending
- [~] **GST-2** GSTR-2B match, ITC reversal (page 23) — CSV/XLSX import and matching built; ITC reversal and reclaim built (ADR 0141 proposed) and shown in GSTR-3B boxes 4(B)(2) and 4(D)(1); portal JSON blocked (no official schema); box mapping and adviser sign-off pending; set-off on matched credit only, 180-day list, last day for credit and composition built; GST on advances (11A, 11B) and amendments not built
- [~] **GST-3** GST payment and set-off, return status (page 23) — set-off, payment journal, recorded filings built; set-off order unverified, interest and late fee entered by hand
- [~] **WHT-1** PAN, payee types, deduction at payment, certificates (pages 24, 25) — PAN, payee type, lower-rate certificates, deduction at invoice and on a supplier advance built; a hand-typed payment voucher does not deduct
- [~] **WHT-2** Challans, interest and late fee (pages 24, 25) — challans built with interest and late fee entered by hand; adviser sign-off pending
- [~] **WHT-3** Return data and certificate tracking (pages 24, 25) — quarterly data with masked PANs and certificate tracking built; no file with full PANs
- [x] **TXR-1** Tax report hub (page 26) — tax reports listed in the report directory

## Phase 5: statements and operations (P1)

- [x] **FS-1** Profit and loss (page 32): CSV, Excel, view by section from revenue to net profit, month, quarter and year columns, previous year
- [x] **FS-2** Balance sheet (page 33): CSV, Excel, view by schedule line, previous year, company columns on the by-branch page
- [x] **FS-3** Cash flow (page 34): CSV, Excel, PDF, indirect and direct methods, month, quarter and year columns, previous year
- [x] **EXP-1** Expense list, approval, attachments (page 20) — list, drafts, edit, approval, attachments, split lines, payment status, search, date range and totals by account
- [x] **INC-1** Income entry and register (page 21) — entry, tax, approval, register, search and date range
- [x] **RCR-1** Recurring transactions (page 22) — schedules, sweep, auto-post with approval, pause, history, editing, failure mail and stop when the creator loses the right
- [~] **FA-1** Fixed asset additions, in `assets` (page 27) — transfer within a branch, maintenance, impairment, register CSV and PDF built; revaluation and moves between branches not built (need an ADR and adviser)
- [x] **DEP-1** Depreciation preview and approval, in `assets` (page 28) — preview, reversal of the latest run, second-person approval, per-asset schedule; cost, depreciation and book value by category
- [x] **RPT-1** Report directory and missing registers (page 35) — directory, journal, payment and receipt registers, financial ratios

## Phase 6: management and administration (P2)

- [x] **CC-1** Cost allocation rules (page 29) — templates, apply at entry, default centre per ledger and centre ledger filter built
- [x] **BUD-1** Budgets (page 30) — budgets, versions, approval, draft editing, cost centre and branch on screen
- [x] **BUD-2** Actual against budget (page 30) — variance, utilisation, overspend flag, CSV export and alert mail
- [x] **PC-1** Petty cash (page 19) — boxes, float limit, top-up, count and difference posting, float edit, close, custodian and count history
- [x] **LA-1** Loans and advances view (page 31) — party advances view with ageing and refund that closes the advance; employee loans stay in the Loans module, which has its own pages
- [x] **RPT-2** Saved report views and scheduled email (page 35) — reports mailed daily, weekly or monthly; saved views of dates and branch; day book grouping by type, day or month with column choice
- [x] **FY-1** Financial year screen (page 38) — year list, month and quarter lock buttons, pre-close refusals, unreconciled-line and opening balance warnings, link to the audit view
- [x] **SET-1** Default accounts and rules (page 39): sales, purchase, cash and bank accounts, default branch, refuse negative cash or bank; approval switches and reversal permission as before
- [~] **AUD-1** Accounting audit view (page 37) — owner and admin view of accounting rows, including refused writes with outcome error; before and after values need a core change with a privacy review; IP is stored by core but not shown here
- [x] **INT-1** Integration status page (page 40) — set-up gaps of accounting and of assets, retail and payroll
- [x] **INT-2** Failed event retry and unposted documents (page 40) — failed events with retry under the same id, and counts of entries not yet in the books (Retail posts with the sale; Sales posts nothing)

## Later

- [~] Multi-currency — foreign documents on base-currency books with realised gain or loss are built (ADR 0129). Multi-currency ledgers were rejected there; period-end revaluation is one of its recorded exclusions Period-end revaluation of open bills is built since (ADR 0145, proposed).
- [~] Consolidation — several companies in one tenant with profit and loss, trial balance and balance sheet by company as a plain sum (ADR 0125). Inter-company eliminations are not built and need a new ADR
- [ ] Direct tax filing — blocked: needs a filing provider or portal credentials, which this work does not have
- [ ] Bank feeds — blocked: needs a bank or aggregator provider and credentials; statements are imported from files
- [x] Tally export (built on `main`, not by this work)
- [x] Public API keys and outbound webhooks (built on `main`, not by this work)

## Checks on Phase 0

- [x] `pnpm lint`, `pnpm build`, API unit and end-to-end tests
- [x] Screens walked through in a browser with two users
- [x] k6 draft flow run once
- [x] k6 report flow (dashboard, ratios, registers and the new list reads) run locally: 480 of 480 checks passed
- [~] Grafana panel seen with Prometheus running — the accounting dashboard's Prometheus queries return data from a local Prometheus under load (2026-12-26); the Grafana container would not start on this machine, so the panels were not looked at and the log panel was not checked
- [x] Member and viewer roles in a browser — every accounting page opened as owner, member and viewer on 2026-12-26 (reading only; writes are covered by API tests)

## Known limits

- Approval covers manual vouchers only. Other modules' postings, reversals, opening balances and year close are not held.
- A business with one admin cannot approve their own drafts, or turn approval off once it is on.
- An approved voucher is posted by the worker, so it appears a few seconds later.
- A draft that failed to post can be edited and submitted again.
