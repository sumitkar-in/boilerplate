# Accounting module

Feature key `accounting` (off by default). Backend `apps/api/src/modules/accounting/`, web `apps/web/src/modules/accounting/`, contracts `packages/contracts/src/accounting.ts`. Functional spec: `ACCOUNTING.md` (this file is the implementation status), `TAX.md`, `docs/architecture/MONEY.md`. Delivery order and task mapping: `docs/DELIVERY-PLAN.md` (T-170 to T-181).

## Status
| Task | Scope | State |
|---|---|---|
| T-170 | contracts, scaffold, chart of accounts (groups, ledgers, default chart) | Done |
| T-171 | voucher types and series | Done |
| T-172 | posting engine | Done |
| T-173 | period locks | Done |
| T-174 | day book | Done |
| T-175 | ledger | Done |
| T-176 | trial balance | Done |
| T-177 | bills and ageing | PR 1 parties, PR 2 bills, PR 3 allocation and ageing and PR 4 web tabs done |
| T-178 to T-181 | day book, ledger, trial balance, bill-wise, tax lines, banking, statements, `crm.lead.converted` consumer | Not started |

## T-170: chart of accounts
Tables (tenant schema, `ac_` prefix, `migrations/0001_init.sql`):
- `ac_groups`: `name`, `nature` (asset, liability, equity, income, expense; CHECK), `parent_id` (self FK, restrict), `template_code`. Unique sibling names (case-insensitive) and unique `template_code`.
- `ac_ledgers`: `name`, unique case-insensitive `code`, `nature`, `group_id` (FK, restrict), `is_contra`, `is_system`. No balance columns: balances come from posted vouchers (T-172), never from the ledger row.

API (`/api/v1/accounting/...`, permission `accounting:<resource>:<action>`):
- CRUD `groups`, `ledgers` (list envelope, search, filters, sort).
- `GET chart/tree`: groups with child groups and ledgers.
- `POST chart/seed-default`: installs the default group-tree chart and 6 system ledgers (Round-off, FX realised and unrealised, Suspense, Retained Earnings, Opening Balance Equity). Repeatable, matches by template code, name and ledger code.

Rules (pure code in `domain/group-tree.ts`, unit tested): a group has the nature of its parent; a ledger has the nature of its group; no cycles; nature cannot change while a group has children or ledgers; system ledgers cannot be edited or deleted; `isSystem` cannot be set by a client; groups with children or ledgers cannot be deleted (FK, 409). Default chart data: `rules/group-tree.template.ts`, flagged `verified: false` (planning default until an adviser signs off).

Roles: admin `accounting:*`; member reads everything and may post vouchers and create or update parties; viewer reads. Chart structure, voucher types, period locks and banking set-up stay with admins. Core migration `0010_accounting_role_permissions.sql` grants these to existing tenants; new tenants get them from `DEFAULT_ROLE_PERMISSIONS`.

Web: Chart of accounts page (tree of groups and ledgers, "Install default chart" on an empty tenant). Group and ledger forms arrive with the shared form components.

## T-171: voucher types and series
Tables: `ac_voucher_types` (`code` unique ignoring case, `kind` one of journal, payment, receipt, contra, sales, purchase, credit_note, debit_note, `is_system`, `is_active`) and `ac_series` (`voucher_type_id` FK restrict, unique `code`, `prefix_template`, `padding` 0 to 12, `reset_policy` never, calendar-year, fiscal-year or monthly, `fiscal_year_start_month`, `is_default`, `is_active`). One default series per type is enforced by a partial unique index.

Numbering is gapless. A series only describes the format. The counter lives in the tenant `number_series` table, keyed `ac-series-<id>` and the period, and is locked with `FOR UPDATE` inside the posting transaction (`core/numbering`). A rollback hands the number back.
- Period key from the voucher date (a plain `YYYY-MM-DD`, no time zones): fiscal-year `2026-27` (April start by default), calendar-year `2026`, monthly `2026-12`, never ``. A back-dated voucher uses its own period's counter.
- Prefix template: letters, digits, `/ . _ -` and `{PERIOD}`. A series that resets must contain `{PERIOD}`, otherwise numbers would repeat. Rendered prefix is at most 32 characters.
- Once a series has issued numbers, its prefix, padding, reset policy and fiscal start month are locked (409). Such a series cannot be deleted, only deactivated.
- System voucher types cannot change code or kind or be deleted. A type's kind is locked once it has series.
- `SeriesService.issueNumber(tx, seriesId, date)` has no HTTP route on purpose: a number issued without a voucher is a gap. `PostingService` (T-172) is its only caller. `GET series/:id/preview?date=` shows the next number without consuming it.
- `POST voucher-types/seed-default` installs 8 types (JV, PV, RV, CV, SI, PI, CN, DN), each with a fiscal-year series `CODE/{PERIOD}/00001`. Planning default, repeatable.

Web: a Voucher types tab lists types with their series, previews the next number, and installs the defaults. Forms for custom types and series are not built yet.

## T-172: posting engine
Tables (`migrations/0003_vouchers.sql`): `ac_settings` (one row, `base_currency`), `ac_vouchers` (header: type, series, formatted `number`, `voucher_date`, `currency`, `total_minor`, `idempotency_key` unique, `request_hash`, `reversal_of_id` unique, `source_type`/`source_id`, `created_by`) and `ac_voucher_lines` (`ledger_id`, `debit_minor`, `credit_minor`, one side positive, `currency`, `line_no`). There is no balance column anywhere: balances come from lines.

Single posting path: `PostingService` is the only writer. `post()` runs in one transaction: advisory lock on the idempotency key (per tenant schema), replay check, validation, number issue (`SeriesService.issueNumber`), header, lines, outbox event. `postWithin(tx, ...)` is for event handlers that must be exactly-once with their own writes (T-181, payroll). Other modules import `PostingService` from `accounting/index.ts` only.

Rules, each enforced twice (service and database):
- 2 to 200 lines, each amount a positive integer within the bigint range, debits equal credits, total equals the header. The database re-checks at commit with deferred constraint triggers on both tables, so a header with no lines or a stray line fails too.
- Append-only: triggers reject UPDATE, DELETE and TRUNCATE on vouchers and lines. There is no update or delete route.
- One currency per tenant: the base currency is set once (`PUT settings/base-currency`, `accounting:periods:update`), voucher currency must equal it, and a trigger locks it once any voucher exists. Posting before it is set returns 409. Multi-currency and FX are not in scope for T-170 to T-181.
- Idempotency: the key is required. Same key and same request returns the original with `replayed: true`; same key and a different request is 409. The hash covers an ordered tuple of the fields, including line order.
- Corrections: `POST vouchers/:id/reverse` posts the same lines on the opposite sides as a new voucher (`reversal_of_id` unique, so once only; a reversal cannot be reversed). Permission `accounting:vouchers:reverse` is admin only (members can post, not reverse).
- A ledger that has postings cannot change group, nature or contra flag (409); renaming is fine; deleting is blocked by the foreign key.
- Events `accounting.voucher.posted` and `accounting.voucher.reversed` carry ids only and commit with the voucher. The core audit log entry is written after commit (different database), ids and number only, no amounts.

API: `GET vouchers`, `GET vouchers/:id`, `POST vouchers`, `POST vouchers/:id/reverse`, `GET settings`, `PUT settings/base-currency`. Amounts are strings of minor units (`^[1-9]\d{0,18}$`).

Not yet: period locks (T-173) will reject a posting date inside a locked period; maker-checker approval above a threshold; voucher PDF and attachments; the web voucher entry screen (the `VoucherEntryGrid` component exists in `ui-common`).

## T-173: period locks
The books are locked through a date: no voucher may be dated on or before it (the lock date itself is locked). The date lives on the single `ac_settings` row (`locked_through`), so a lock change and a posting in flight serialise on that row: posting reads it `FOR SHARE`, a change takes it `FOR UPDATE`, and a voucher can never slip past a lock change. Migration `0004_period_locks.sql`.
- Enforced twice: `PostingService` returns 409 "locked through X" (after the idempotency replay check, so a retry of a voucher posted before the lock still replays), and the `ac_vouchers_open_period` trigger rejects the insert even when the service is bypassed.
- `GET periods` returns the lock date, the base currency and the history. `PUT periods/lock {lockedThrough, reason}` sets the date (`null` removes the lock). Admin only (`accounting:periods:update`); members can read.
- Rules (pure `domain/period-lock.ts`): a real date, not in the future, not a no-op, and reopening (moving the date back or removing the lock) needs a reason of at least 3 characters.
- Every change is appended to `ac_period_lock_log` (previous date, new date, reason, user) in the same transaction, and the table rejects UPDATE, DELETE and TRUNCATE. Limit: the log is written by the service, so a raw `UPDATE ac_settings` would skip it; only the posting rule is a database guarantee.
- Events `accounting.period.locked` and `accounting.period.unlocked` carry the previous and new dates. The after-commit audit entry has dates only, never the free-text reason.
- Reversals default to today, which is after any lock (a lock cannot be in the future), so a locked-period voucher can still be corrected; a reversal dated inside the lock is refused.
- One clock: today is UTC (`clock.ts`) for both the reversal default and the future-date rule. For a tenant ahead of UTC this is still yesterday for a few hours after midnight; a per-tenant time zone is a later change.
- Web: a Periods tab with the base currency (set once, locked after the first voucher), the lock date, and the history.
- Not built: maker-checker approval of lock changes (MONEY-AND-STATUTORY.md lists it); locking per entity or per module; automatic fiscal-year-end close.

## T-174 to T-176: day book, ledger, trial balance
Read-only reports over posted vouchers, under `accounting/reports/*`, permission `accounting:reports:read` (members and viewers have it). No new tables: every figure is computed from `ac_voucher_lines`, never stored. Pure maths in `domain/reports.ts`; queries in `reports.service.ts`.
- `GET day-book?from&to&voucherTypeId&limit&offset`: vouchers in date order (then creation order) with type, narration and total. Paged on the server; `rangeTotalMinor` sums the whole range, not the page.
- `GET ledger?ledgerId&from&to&limit&offset`: opening balance (everything before `from`), each line with a running balance, period debit and credit, closing balance. The running balance is a window over the whole filtered range before `LIMIT`, so page two carries on from page one. Totals cover the range, not the page.
- `GET trial-balance?from&to`: every ledger with movement or a balance: opening, period debit and credit, closing, each shown net on one side. Column totals are returned with `balanced`; if the books were ever inconsistent the report says `balanced: false` instead of hiding it (cannot happen through `PostingService`, which the database also enforces).
- Amounts are strings of minor units; a balance is `{minor, side: Dr|Cr|''}`. Sums run in Postgres numeric and are read as `bigint`, so amounts beyond 2^53 stay exact (tested).
- Dates are real `YYYY-MM-DD` values, `from` not after `to`, `limit` at most 500; bad input is 400.
- Web: Day book, Ledger and Trial balance tabs with a from/to filter. Day book and ledger lines use `AdvancedDataTable` with server paging (toolbar, sort and filter off: the server fixes the order). The trial balance is the one exception, a plain table, because `AdvancedDataTable` has no totals footer. Every response carries the base `currency`.
- Not built: per-group subtotals, drill-down from trial balance to ledger, CSV/PDF export of reports (export belongs in the worker), the nightly verifier job (T-176 asks for one; for now `balanced` is checked only when someone opens the report).

## T-177 PR 1: parties
One `ac_parties` table with a `kind` (customer, vendor or both). Migration `0005_parties.sql`.
- **One sub-ledger per party.** Creating a party also creates its ledger(s) in the same transaction: `R-<code>` under Trade Receivables (asset) for customers, `P-<code>` under Trade Payables (liability) for vendors, both for `both`. The groups are found by template code (`trade-receivables`, `trade-payables`), so the default chart must be installed first (409 otherwise, and nothing is half-created). Why per party and not a shared control ledger: the voucher lines table has no party column and is append-only, so a shared control ledger could not say which party a line belongs to. With a ledger per party the ledger report is the party statement, and the later bill and settlement rules (the settlement hits the same party's ledger; on-account = ledger balance minus open bills) work without touching the lines table. The cost is many ledgers in the chart for a tenant with many parties.
- The kind and code are fixed at creation (the database also checks that the ledgers match the kind); name, email, phone, tax id and `isActive` can change, and a rename renames the sub-ledgers.
- Delete is only for a party nothing was posted to (it removes the ledgers too); otherwise deactivate.
- `crm_account_id` is a plain unique uuid with no foreign key (crm tables exist only for tenants with CRM); T-181 fills it.
- PII: `email`, `phone` and `taxId` are listed in `PARTY_PII_FIELDS` in the contracts and are never written to audit or logs. Permissions `accounting:parties:*` already existed: members read, create and update; admins delete.
- Deferred: party CSV import/export (belongs in the worker).
- **Web (PR 4):** Parties, Bills, Receipts and payments, and Ageing tabs. Allocate and Auto-allocate show only for owners and admins (the server needs `accounting:bills:update`). Reversing an allocation has no UI because there is no list-allocations endpoint yet. Amounts are formatted with the currency's decimals; typed bucket edges are checked against the server rule before the request.

## T-177 PR 2: bills
A bill is created only by a voucher line that carries a `bill` block, posted through `PostingService`: `{ billNo, dueDate? }` on a debit to a customer's receivable ledger (receivable bill) or a credit to a vendor's payable ledger (payable bill). Migration `0006_bills.sql`.
- **Nothing is taken from the client that can be derived:** the party comes from the line's ledger, the direction from the side, the amount and currency from the line, the bill date from the voucher date. The due date defaults to the bill date and cannot be earlier. A bill on the wrong side (a credit to a receivable ledger is a settlement, PR 3), on a ledger that is not a party's, or for an inactive party is 400. A reversal cannot create bills.
- **One database transaction:** the voucher, its lines, its bills and the `accounting.bill.created` events (ids only) commit or roll back together, so a rejected bill leaves no voucher and burns no number.
- **Insert-only, checked by the database:** `ac_bills` rejects UPDATE, DELETE and TRUNCATE, and a `BEFORE INSERT` trigger checks the bill against its voucher line (the party's own ledger for its direction, same amount and currency, dated like the voucher) so it holds even if the service is bypassed. A composite foreign key points at the exact line.
- **No double booking:** a bill number is unique per party and direction, ignoring case and spaces (the classic double payment); a duplicate is 409. The same number is fine for another party.
- **Idempotent:** the request hash only adds parts for lines with a bill, so a voucher without bills hashes exactly as before (pinned by a unit test) and old retries still replay. A replay returns the stored bills; the same key with a different bill is 409.
- **Status is derived:** a bill is `reversed` when its voucher has been reversed, and then has nothing outstanding; otherwise `open`. Outstanding is the bill amount for now; PR 3 subtracts allocations.
- `GET bills?partyId&direction&status&limit&offset` (due date order, server-paged) and `GET bills/:id`, permission `accounting:bills:read`.
- A party's own ledgers can no longer be renamed, moved or deleted directly (409); change the party instead.
- For PR 3: refuse to reverse a voucher whose bills have live allocations; members have `bills:read` only, so allocating is admin-only unless a role grant is added.

## T-177 PR 3: allocation, auto-allocation and ageing
Migration `0007_allocations.sql`. A settlement is a receipt (a credit on a customer's receivable ledger) or a payment (a debit on a vendor's payable ledger).
- **Allocations point at the settlement line**, not just the voucher: `ac_bill_allocations` stores `(settlement_voucher_id, settlement_line_no)` with a composite foreign key, so one receipt line can never be used twice, and one receipt can pay several parties. Append-only; undoing an allocation inserts a mirror reversal row (once; a reversal cannot be reversed). Outstanding on a bill and unapplied cash on a line are derived (`ac_net_allocated_to_bill`, `ac_net_allocated_from_line`), never stored.
- **Caps, in the database too:** net allocations never exceed the bill amount nor the line amount. A trigger locks the bill row and then the line row `FOR UPDATE` (always in that order) before summing, so two concurrent allocations from one line cannot both pass under READ COMMITTED (tested: exactly one of two concurrent 100 allocations from a 100 line succeeds). The service takes the same locks and gives clean 4xx errors; the trigger backstops it.
- **Derived, never from the client:** party, direction, currency, and the allocation date (the later of the bill date and the settlement date; a reversal row is dated today at the earliest).
- **Reversed vouchers are inert:** a reversed bill, a reversed settlement, or the credit a reversal posts on the party ledger can never be allocated or show up as an unapplied receipt.
- **A voucher with live allocations cannot be reversed**: undo the allocations first. A `BEFORE INSERT` trigger on `ac_vouchers` enforces it with the same lock order (an allocation racing a reversal cannot both win); the service pre-checks for a clean 409.
- `POST bills/:id/allocate` (manual), `POST settlements/auto-allocate` (oldest due date first, exact by construction, remainder stays on account), `POST allocations/:id/reverse`, `GET settlements?partyId&direction&all` (unapplied per receipt or payment). Idempotency keys: the same key and request replays the stored rows, the same key with another request is 409 (the batch key covers all rows one auto-allocation writes). Events `accounting.bill.allocated|deallocated` commit with the rows; the audit entry follows the commit; ids only.
- **Permissions:** changing allocations needs `accounting:bills:update`, which only owners and admins hold. Members can read settlements and ageing but not allocate. Giving members this needs a role-grant core migration; not added.
- **Bill status** is now `open` (outstanding), `settled` (fully allocated) or `reversed`, computed in SQL so paging stays on the server.
- **Ageing:** `GET reports/ageing?direction&asOf&partyId&edges` (default buckets current, 1-30, 31-60, 61-90, 90+ days past due, edges 30,60,90; a bill due today is current). As of a date it counts only bills dated on or before it, only allocations dated on or before it, and a reversal only once the reversal voucher is dated on or before it. Bucketing is pure code (`domain/ageing.ts`), amounts stay bigint.
- **Tie-out (tested):** open bills minus unapplied settlements equals the party ledger's closing balance. Not covered: a debit to a party ledger without a bill block (a manual adjustment) is not a bill, so it would show as a difference; a nightly sub-ledger verifier is deferred.

## Invoice and expense entry
A thin layer over the posting engine, with no tables of its own: it checks the document, builds the voucher lines with pure code (`domain/invoice.ts`) and posts through `PostingService`, so balance, period lock, base currency, numbering and idempotency apply unchanged. Permission is `accounting:vouchers:create` (members can enter documents, viewers cannot). Corrections are reversals.
- `POST accounting/invoices/sales`: `partyId` (customer or both), `date`, `dueDate?`, `currency`, `items[{ledgerId, amountMinor, narration?}]`, `idempotencyKey`. Debits the party's receivable with the total (one bill) and credits each income ledger. **The bill number is the gapless SI voucher number**, so the client never types it; a retry replays to the same number.
- `POST accounting/invoices/purchase`: as above plus the vendor's own `billNo` (required, unique per vendor, case-insensitive). Items debit expense or asset ledgers; the vendor's payable is credited with the total (one bill).
- `POST accounting/expenses`: items debit expense ledgers. Give exactly one of `paidFromLedgerId` (cash or bank, an asset ledger; a PV voucher, no bill) or `partyId` + `billNo` (a vendor, on credit; a PI voucher and a payable bill).
- The voucher type is found by kind (sales, purchase, payment), never by id or code; 409 when none is active. A party's own ledgers cannot be used as item or payment ledgers (use `partyId`). 1 to 100 items; each amount a positive integer of minor units; the total is exact (bigint).
- A sales invoice's bill takes the voucher number through a bill block without a `billNo`; the request hash covers that, so a replay returns the same invoice. The generic voucher endpoint still requires a `billNo`.
- **Not here yet:** tax lines (T-178), quantity times rate (a rounding point), item masters, drafts or editable invoices (a new mutable table, needs its own spec), credit and debit notes. Use a reversal then a new invoice to correct one.

## Drafts, approval, documents and export (Phase 0)
- Drafts (`ac_voucher_drafts`, ADR 0128): journal, payment, receipt and contra are saved, edited by their creator and posted once through the posting service. Status: draft, submitted, rejected, failed, posted, cancelled. A failed draft can be edited and submitted again.
- Approval: ticked kinds in Settings must be approved by someone other than the creator, through core approvals. Direct posting of those kinds is refused; while any kind is ticked, voucher types that cannot be drafted are refused on the direct route too. Removing a tick needs a second person. The worker posts after approval.
- Not covered by approval: other modules' postings, reversals, opening balances and year close. A business with one admin cannot approve their own drafts.
- Documents (`ac_attachments`): PDF, PNG or JPEG, checked by content. Files on a posted voucher cannot be removed. Limits: `ATTACHMENT_MAX_BYTES` (5 MB), `ATTACHMENT_MAX_PER_RECORD` (10).
- Export: day book, ledger, trial balance, profit and loss, balance sheet, cash flow, ageing and bills as CSV, Excel or PDF, built by the worker within the requester's branches. Excel import for parties, cost centres and tax masters (first sheet, same columns as CSV).
- What is pending: [accounting-checklist.md](accounting-checklist.md).

## Tests
Unit: `domain/group-tree.spec.ts` (cycles, natures, tree build, template integrity), `domain/numbering-period.spec.ts` (period keys, prefix templates), `domain/invoice.spec.ts` (line building, exact sums, natures, hash), `domain/allocation.spec.ts` (FIFO incl. a seeded property and 2^53), `domain/ageing.spec.ts` (bucket boundaries, edges), `domain/bill.spec.ts` (direction, number, due date), `domain/party.spec.ts` (code rules, kind to ledgers), `domain/reports.spec.ts` (sides, trial balance rows and totals, ranges), `domain/period-lock.spec.ts` (boundary and lock-change rules), `permissions.spec.ts` (every route permission is defined in the contracts), `domain/voucher.spec.ts` (balance, bounds, 2^53 exactness, reversal, request hash), `core/rbac/role-migrations.spec.ts`. E2E: `test/accounting.e2e-spec.ts`, `test/accounting-series.e2e-spec.ts` (gapless per period, rollback returns the number, 15 concurrent issuers, format lock), `test/accounting-invoices.e2e-spec.ts` (sales number equals voucher number and is gapless, replay, purchase duplicate bill, paid and credit expenses, party kind and ledger nature rules, base currency, period lock, voucher type lookup, member and viewer access, trial balance and bill tie-out), `test/accounting-allocations.e2e-spec.ts` (manual and auto allocation, caps, derived date, replay, concurrency, allocation reversal, voucher reversal guard, reversed vouchers inert, database guards, ageing as of dates and custom buckets, ledger tie-out, member access), `test/accounting-bills.e2e-spec.ts` (bills from lines, wrong side, derived fields, duplicates, replay and hash compatibility, reversal, inactive party, paging, database guards, party-owned ledgers, member read), `test/accounting-parties.e2e-spec.ts` (needs the chart, sub-ledgers per kind, validation and unique codes, rename, fixed code and kind, search and paging, delete rules, member access), `test/accounting-reports.e2e-spec.ts` (date order, range and paging totals, running balance across pages, side flips, 2^53 exactness, trial balance balances with opening carried forward, validation, member read), `test/accounting-periods.e2e-spec.ts` (lock boundary, replay before a lock, reversals around a lock, reopen with reason, log, database bypass, member gets 403 on lock, base currency, reverse and install), `test/accounting-posting.e2e-spec.ts` (idempotency under 8 concurrent retries, 10 concurrent posts get consecutive numbers, nested line validation, reversal, and the database refusing UPDATE, DELETE, TRUNCATE, unbalanced lines, empty headers and mixed currencies even when the service is bypassed). k6: `tests/k6/scenarios/accounting.js`. Grafana: `accounting.json`.

## Enable for a tenant
Set `feature_flags(tenant_id,'accounting',enabled=true)`, run `pnpm migrate:module accounting`, then open Accounting and install the default chart.

## Voucher branch (ADR 0091)

`ac_vouchers.branch_id` is a nullable uuid with no foreign key (branches live in core, `core/org`). `branchId` is an optional field on manual vouchers, sales and purchase invoices and expenses. `PostingService` validates it through `BranchesService.assertUsable` (400 for an unknown or inactive branch); it joins the idempotency hash only when present, so every earlier request still replays. A reversal inherits the original's branch and is not re-checked, so a voucher of a since-closed branch can still be reversed. Vouchers posted before migration `0008` keep a NULL branch; the append-only table cannot be backfilled. Branch-wise reports are not built yet.

## T-178 PR 1: tax codes, dated rates and the calculator

Archetype-neutral (TAX.md A1, split variant). Nothing in code names a country or a local tax: a tax code has components, each with a **scope** (`always`, `within` one sub-jurisdiction, or `between` two) and a rate in **basis points**; display names such as Central or Integrated live in the rate rows, from the rule pack.

- **Tables** (`0009_tax.sql`): `ac_tax_codes` (code fixed, kind goods or service, rate class standard, reduced, zero, exempt, out-of-scope, special), `ac_tax_rates` (insert-only; no `effective_to`: a rate applies from `effective_from` until a later row for the same code and component; unique on code, component and date; update, delete and TRUNCATE blocked by trigger; carries `verified` and `source`), `ac_party_tax_profiles` (the party's jurisdiction, apart from `ac_parties`), `ac_tax_settings` (company jurisdiction, scheme, price-inclusive default).
- **Calculator** (`domain/tax.ts`, pure bigint on `core/money`): line-level. The line's tax is rounded once, then split across the applicable components by rate with largest-remainder allocation, so the parts always add up (M8). Inclusive prices extract the net with one rounding. Tested with golden fixtures and a property loop over every rounding mode. Document-level rounding is not built.
- **Preset** (`rules/presets/gst-sample.ts`): a `RuleFile` loaded through `core/rules-runtime`, immutable and marked `verified: false` (planning defaults, sample slabs 0, 5, 18 and 40 percent). `POST accounting/tax/presets/install` clones it into the tenant's own rows and never overwrites.
- **API:** `tax-codes` CRUD (code, kind and rate class fixed after creation), `tax-rates` list and create, `tax/settings`, `parties/:id/tax-profile`, `tax/presets/install`, and `tax/preview` (calculates, posts nothing). Admins change tax data; members read and preview.
- **Role grants:** new resources `tax-codes`, `tax-rates`, `tax-settings`, `tax-profiles`; core migration `0013` adds their read access to members and viewers. The role-migrations spec now checks the union of a module's migrations against the contracts.
- **Not built (PR 2 onward):** `ac_tax_lines` and tax on invoices and expenses, the settings lock after the first tax line, the tax web tabs.

## T-178 PR 2: tax lines and tax on invoices and expenses

- **`ac_tax_lines`** (`0010_tax_lines.sql`): one row per item and component, written with the voucher in the same transaction. It holds the code, the rate row id and `rate_bp` it used, the base, the amount, supply (`within` or `between`), direction (`output` or `input`), recoverability, currency and the ledger it posted to. Append-only (update, delete and TRUNCATE blocked), unique per voucher, item and component.
- **Database checks:** a tax line's currency must equal its voucher's, and a deferred constraint trigger checks at commit that, for every ledger a voucher has tax lines on, the tax lines add up to the voucher lines on that ledger. The company jurisdiction and scheme in `ac_tax_settings` cannot change once any tax line exists; inclusive pricing still can.
- **Documents:** `taxCodeId` is optional on each item of a sales invoice, purchase invoice and expense; `priceInclusive` and `counterpartyJurisdiction` (for an expense paid now) are optional on the document. The company jurisdiction must be set in the tax settings, and the party needs a tax profile or the expense a `counterpartyJurisdiction`; otherwise 400 and nothing is posted. A code with no rate in force on the document date is 409.
- **Posting:** `domain/tax-plan.ts` plans each taxed item (pure), `TaxService.planDocument` resolves rates and the component ledgers, and `PostingService` writes the tax lines inside the voucher's transaction. Sales credit a payable ledger per component (`TAXOUT-<COMPONENT>`, group Duties and Taxes Payable); purchases and expenses debit an input-credit ledger (`TAXIN-<COMPONENT>`, group Tax Receivable). Both are created as system ledgers the first time a component is used. The party's total, the bill and the cash credit include the tax; for inclusive prices the item's ledger gets the net. A zero-rated component has a tax line with amount 0 and no voucher line.
- **Idempotency:** tax lines join the request hash only when present, so every earlier request still replays; the same key with a different tax code or `priceInclusive` is 409.
- **Reversals** post the opposite voucher lines and carry no tax lines. Tax reports (returns) must net a voucher's tax lines against its reversal through `reversal_of_id`.
- **Not built:** blocked and partial input credit (every input line is `full`), credit utilisation, returns, document-level rounding, per-item tax from the inventory item master (INV-7), the web UI.

## T-178 PR 4: golden fixtures and k6

- **Golden fixtures** (`domain/tax-golden.spec.ts`): table-driven, hand-worked cases for the sample pack: every slab (0, 5, 18, 40 percent), within and between, exclusive and inclusive, rounding modes, odd-unit splits, mixed lines taxed per line. Each case also checks that the parts add to the line tax and base plus tax equals gross. TAX.md asks for 40 or more per pack; reverse charge, nexus, withholding and stacked jurisdictions are not built, so their fixtures wait for those features.
- **k6** (`accountingTaxFlow` in `tests/k6/scenarios/accounting.js`, wired into `main.js` after the posting flow): installs the sample preset, sets the company jurisdiction, previews 18 percent within and between jurisdictions. Preview posts nothing, so the run leaves no vouchers.

## T-181: CRM lead conversion creates the party

- `crm.lead.converted` (payload ids only) is consumed by `accounting.crm-lead-converted`, registered by `AccountingModule` and run by the worker's relay. The worker therefore loads `AccountingModule` and `OrgModule`; without them the handler never fires.
- The handler works inside the relay's transaction (the same one that records the inbox row): it reads the CRM account through `CrmService.getAccountInTx`, creates a `customer` party with code `CRM-<account id without dashes>` and its receivable sub-ledger through `PartiesService.createInTx`, sets `ac_parties.crm_account_id`, and links the account through `CrmService.linkAccountingPartyInTx`. The party and the link commit together or not at all.
- Idempotent: an account that already has `accounting_party_id` is left alone (linked by hand or by an earlier run); a party already holding the `crm_account_id` is only linked.
- With the default chart missing the party cannot be made (409). The relay retries with backoff and dead-letters after its attempts; install the chart and re-queue. With accounting off for the tenant the handler is skipped and never replayed.
- No voucher is posted, so no audit entry from `postWithin`. Party name, email and phone come from the CRM account at handling time and are never in the event.

## Period locks with a from and a to date

- Besides the through-date lock (T-173), a period can be locked **from one date to another** (both inclusive): `POST accounting/periods/ranges {from, to, reason?}`. Vouchers dated inside an active range are refused with 409; dates before and after it stay open. Ranges may not overlap while active (an adjacent day is fine); the end date cannot be in the future (UTC today); `GET accounting/periods` now also returns `ranges`.
- Reopen with `POST accounting/periods/ranges/:id/unlock {reason}` (reason of at least 3 characters). A range is never deleted or edited: unlocking stamps `unlocked_at/by` and the reason once, so `ac_period_locks` is its own history. Both calls are admin only (`accounting:periods:update`), write an audit entry (dates only, never the reason) and an event (`accounting.period-range.locked` / `.unlocked`).
- `0011_period_ranges.sql`: table with a CHECK on the order and an exclusion constraint on active ranges, a guard trigger (only the unlock columns may change, once; no delete or TRUNCATE) and an extended `ac_check_open_period()` so a raw insert into a locked range is refused. A lock change takes the settings row `FOR UPDATE` and postings read it `FOR SHARE`, so a lock and an in-flight posting serialise.
- A reversal defaults to today, so a voucher in a locked range can still be corrected; a reversal dated inside the range is refused. Web: the Periods tab has a Locked periods card (From, To, Reason, Lock period) with the list and Unlock.

## T-180: financial statements (read-only)

- `GET accounting/reports/profit-loss?from&to` and `GET accounting/reports/balance-sheet?asOf`, permission `accounting:reports:read` (members and viewers can read). No tables: every figure is summed from posted voucher lines, like the other reports.
- Each section is the chart's group tree for one nature, rolled up with a subtotal per group and the ledgers beneath it, on the nature's normal side (income, liabilities and equity are shown positive). A contra ledger comes out negative and reduces its group. Empty groups and zero ledgers are left out.
- **Profit and loss** is movement inside the period: income, expense and profit (income minus expense; a loss is negative).
- **Balance sheet** is always from the start of the books through `asOf`. There is no year-end close, so all income minus expense to date appears inside equity as `profitToDate`. `balanced` is false only if assets differ from liabilities plus equity, which cannot happen through `PostingService`; the report says so rather than hide it.
- Money is minor-unit strings plus the books' currency. Reversals are ordinary vouchers, so they net out with no special case.
- Not built: comparative periods, cash flow, notes, drill-down links to the ledger report, and a web page (see plan).

## Tax policy is data (R-1 to R-3)

- **Rounding:** `ac_tax_settings.rounding_mode`; null means the preset's mode (`rounding.mode`, declared once in `rules/presets/gst-sample.ts`). Each posted tax line stores the mode it used (`ac_tax_lines.rounding_mode`; null on lines posted before `0012`).
- **Input credit:** `ac_tax_credit_rules` maps a rate class to `recoverable` or `blocked`. Blocked input tax is posted to the component's blocked (expense) ledger, never to the item's ledger, because the commit check compares tax lines to voucher lines per ledger. Partial credit is not built: `ac_tax_lines` is unique per voucher, item and component, so it needs a split row and a new migration.
- **Ledgers:** `ac_tax_ledger_map` (direction, component, treatment) points to a ledger whose nature suits the treatment. `POST tax/presets/install` creates the preset's ledgers and map (run it again after installing the default chart if the chart was missing). An unmapped component is a 409; a tax ledger that is also an item ledger on the document is a 400. Books that already posted tax keep their `TAXOUT-`/`TAXIN-` ledgers through a one-time carry-over in `0012`.
- **Routes** (permission `accounting:tax-settings:*`): `tax/settings` (now with `roundingMode`, `effectiveRoundingMode`), `tax/credit-rules`, `tax/ledger-map`.
- **Idempotency:** the tax-line ledger id is no longer in the request hash (it is already hashed through the voucher lines); the rounding mode and treatment are snapshots, not hashed.

## Chart, voucher types and system roles are data (R-4, R-10, R-11)

- **Presets:** the default chart (`rules/presets/chart-default.ts`) and the voucher-type set (`voucher-types-default.ts`) are versioned, immutable rule files marked `verified: false`, like the tax preset. Installing copies them into the tenant's own rows. The chart pack also declares the role of each system ledger, the nature each role needs, and where each party kind's own ledger goes.
- **Settings tables** (`0013`): `ac_party_settings` (kind receivable or payable, control group, ledger code template such as `R-{code}`) and `ac_system_ledgers` (role to ledger). The chart install fills both in the same transaction, never overwrites a tenant's choice, and installing again is safe. A tenant that has no chart has nothing mapped, and creating a party returns 409.
- **Roles:** round-off, suspense, opening balance, retained earnings, FX realised and FX unrealised (typed constants in contracts). Code asks `AccountingSettingsService.systemLedgerId(db, role)`; an unmapped role is a 409 that says what to do. Nothing looks a ledger up by its code string.
- **Rules on change:** a role needs a ledger of its nature; a control group needs the matching nature; a code template holds `{code}` once, uses only letters, digits, dots, dashes and underscores, and must fit the 64-character ledger code with the longest party code. A new template applies to parties created afterwards, and old ledgers keep their code.
- **Routes** (permissions `accounting:periods:read` and `update`, so admins configure and everyone reads): `GET accounting/settings/maps`, `PUT accounting/settings/system-ledgers`, `PUT accounting/settings/party-control`. Changes are audited by role or kind, never by amount.
- **Not built:** a settings screen, and moving the voucher-type series naming (`{code}/{PERIOD}/`) and the CRM party prefix (R-5) into settings.

## Ageing edges are a tenant setting (R-6)

- `ac_settings.ageing_edges` (`0014`, integer array, null = default). The default `[30, 60, 90]` and the limits (up to 6 edges, 1 to 3650 days) are declared once in `domain/ageing.ts` and shared by the setting and the request check.
- `PUT accounting/settings/ageing-edges` with `{ edges: [..] }`, or `null` to go back to the default (periods permissions, audited by the edges only). `GET accounting/settings` returns `ageingEdges` and `defaultAgeingEdges`.
- The ageing report uses, in order: the request's `edges`, the tenant's setting, the default.

## Party registration and contact details (P-1)

- `ac_party_details` (`0015`): registration type, contact person, address, city, postal code. The last four and the existing email, phone and tax id are PII (`PARTY_PII_FIELDS`): never logged, and the audit entry lists field names only.
- Registration types and whether each needs, may have or must not have a tax id, plus the tax id format and how many leading characters name the jurisdiction, are rule data in `rules/presets/party-rules.ts` (`verified: false`). They are checked on write, in code, with no database CHECK, so existing rows stay valid. A party with no type chosen is not checked.
- Changing a party's tax id re-checks it against the type it already has and against its tax profile jurisdiction.
- No uniqueness on tax id, phone or email (plan question 5).

## Party tax id history (P-2)

- `ac_party_tax_id_history` (`0016`): previous and new id, who, when. Insert-only (update, delete and TRUNCATE are blocked by trigger), written in the same transaction as the change. A save of the same value writes nothing.
- The ids are PII: the audit entry (`accounting.party.tax-id-changed`) names the party only. Read with the parties read permission.
- A party with history cannot be deleted (409): deactivate it, so the history never loses its party.

## Party credit limit and credit days (P-3)

- `ac_party_credit` (`0017`): limit (bigint minor units plus currency, the base currency when it was set) and credit days.
- The limit never blocks. `POST accounting/invoices/sales` returns `warnings[]` (`credit_limit_exceeded`, with the limit and the exposure) when the party's receivable, as it stood right after that voucher, is above the limit. The warning is recomputed from the immutable lines, so a replay with the same idempotency key returns the same warning, and warnings are not part of the idempotency hash. The web shows them on the posted card until dismissed.
- Credit days default the due date of a sales or purchase bill when the request has none. If the credit days change between two retries of the same key, the derived due date differs and the retry is refused as a different request (409).
- The ceiling for credit days is `MAX_CREDIT_DAYS`, declared once in `domain/credit.ts`.

## Party opening balance (P-4)

- `POST accounting/parties/:id/opening-balance` posts one journal voucher: the party ledger against the `opening_balance` system ledger, stamped `source_type = accounting.party-opening`, `source_id = party id`. Amounts are minor units of the base currency.
- **Date rule:** on or before the earliest voucher that is not an opening voucher (a reversal of an opening voucher does not count). With no trading yet any date goes, and opening vouchers never block each other, so every party can take its balance in turn.
- **Owed or advance:** `owed` (the customer owes us, we owe the vendor) carries a bill, so ageing and settlement include it; the vendor's invoice number is required. `advance` is the other direction and has no bill.
- **One per party:** a second request is 409 until the first is reversed (then a new one is allowed). A retry with the same idempotency key replays. The party row is locked, so two concurrent requests cannot both pass the check.
- Members may post (`accounting:vouchers:create`), as for any voucher.

## Parties CSV and filters (P-5)

- `POST accounting/csv/export` and `POST accounting/csv/import` only enqueue a BullMQ job (`accounting-csv` queue); the processor runs in the worker. Permission is `accounting:parties:read` for export and `accounting:parties:create` for import, checked per resource. Job status and the finished file come from `GET accounting/csv/jobs/:jobId` and `.../download`; a job from another tenant is 404.
- **Import columns:** `code`, `name`, `kind`, `email`, `phone`, `taxId`, matched case-insensitively; other columns are ignored. Each row is validated like a create request and goes through `PartiesService.createFromDto`, so the sub-ledgers and settings apply. A code that already exists (any case) is counted as `existing` and not changed, so running a file twice is safe. Bad rows are counted as `skipped` with line numbers (the first 50 are reported). Opening balances are not imported.
- **Limits** (rows per job, page size, error count, file size, retention) are declared once in `jobs/accounting-csv.types.ts`.
- **Export** writes the list as it is filtered on screen: `search`, `filters` and `registrationType` are applied server-side, in pages.
- **List filters:** `GET accounting/parties` takes the shared `search`, `filters` (kind, isActive and so on), sort and paging, plus `registrationType` (a type, or `none` for parties that have not chosen one).

## Undo an allocation (screen)

- `GET accounting/bills/:id/allocations` (permission `accounting:bills:read`) lists the originals applied to a bill, each with `reversedAt` (null while it stands) and `undoable`. The mirror rows that undo an allocation are not listed on their own.
- The bill view dialog shows them with the voucher number, date and amount. Roles that may change allocations (`accounting:bills:update`) get an Undo button on the live ones, behind a confirm. It calls `POST accounting/allocations/:id/reverse` with a fresh idempotency key per attempt; the bill becomes outstanding again and the list refreshes.

## Branches (multi-branch books)

- A voucher has at most one branch (`ac_vouchers.branch_id`, ADR 0091); the entry screens (invoices, expenses, manual vouchers, party opening balances) offer an optional picker of the active branches, hidden when the tenant has none.
- **Reports** take `branchId` (a branch id, or `none` for vouchers without a branch; omitted means all): day book, ledger (the opening balance uses the same filter, so opening plus movement equals closing), trial balance, profit and loss, balance sheet (the profit carried into equity is summed from the same rows), bills, ageing and settlements. Because a voucher has one branch, each branch's trial balance and balance sheet balance on their own, and each branch plus "none" adds up to the consolidated figure.
- **Bills** belong to the branch of the voucher that raised them (`branchId` is on each bill row). **Cross-branch settlement is allowed**: a receipt or payment posted in another branch may be allocated to a bill, so central collection works. The consequence: a branch's ageing equals its receivable or payable control balance only while allocation stays inside the branch; the consolidated figures always tie.
- Settlement lines (receipts and payments) carry the branch of their own voucher.
- **By-branch reports:** `GET accounting/reports/by-branch/profit-loss` and `.../by-branch/trial-balance` take a date range and return one column per branch (in code order), a column for vouchers without a branch (`none`) and the consolidated total, from one grouped query. Income counts credit minus debit and expense debit minus credit; the trial balance shows closing debit minus credit per ledger, so every column nets to zero when it balances. Amounts are exact minor-unit strings; a branch with no movement reads `0`. The web has no separate tab for them: the report bars filter by branch instead (the API stays for integrations).
- **Per-user branch access (ADR 0092):** an admin can limit a user to some branches (`PUT org/users/:userId/branches`; an empty list removes the limit). A limited user sees only vouchers of those branches (a voucher outside them, or without a branch, is a 404): voucher lists and detail, the day book, ledger, trial balance, statements, bills, settlements, ageing and allocations, and the by-branch reports show only their branches. They must name one of their branches when posting (403 otherwise), cannot reverse or allocate across branches they cannot see, and the branch pickers offer only theirs. Users holding `org:user-branches:update` (admins) are never limited. Ledgers, parties, voucher types and tax codes stay shared. The credit warning's total exposure is deliberately company-wide.
- **Branches screen:** Setup > Branches lists, creates, edits and deactivates branches (a branch is deactivated, never deleted; its code is fixed once created). The branch filter is always shown on the day book, ledger, trial balance, bills, ageing and settlements; the branch picker on entry screens appears once a branch exists.

### Comments, history, saved views and bulk actions

- `GET accounting/activity` reads the history of a voucher or draft from the records themselves (draft, approval steps, files, comments, posting, reversal). `POST accounting/activity/comments` adds a comment; a comment is never edited or removed.
- `POST accounting/voucher-drafts/bulk` submits, posts or cancels up to 100 drafts, one at a time, and reports each.
- `saved-views` (core) keeps a person's own list views. Limits: `SAVED_VIEWS_MAX_PER_LIST`, `SAVED_VIEWS_MAX_STATE_CHARS`.

### Ledger controls, voucher list and general ledger

- A ledger can be deactivated, can require a cost centre or branch, and can take an opening balance or be merged into another (`POST accounting/ledgers/:id/opening-balance`, `/merge`). Both post through the posting service without draft approval.
- `PUT accounting/groups/order` orders sibling groups. `ac_settings.backdate_days` (`PUT accounting/settings/backdating`) limits how far back a manual voucher or draft may be dated.
- `GET accounting/vouchers/list` lists vouchers and unposted drafts together; drafts appear only to users who may read drafts.
- `GET accounting/reports/ledger` filters by `kind`, `find`, `side` and `reversed`. Filters narrow the lines listed; the running, opening and closing balances stay those of the whole ledger.

## Defaults, printing and the approvals page (SET-1, VM-1, APR-1)

- `GET/PUT settings/defaults`: sales, purchase, cash and bank ledgers, default branch, and `blockNegativeCash`. A sales or purchase line without a ledger takes the default; an expense that names no account is paid from the default cash, else bank, account; a document without a branch takes the default branch if the caller may use it.
- `blockNegativeCash` refuses a voucher that would leave a cash or bank ledger (`cash-ledgers.ts`) below zero. Overdraft and cash credit accounts, reversals and the year-end close are exempt.
- `PUT settings/print`: title, footer and terms of the voucher PDF.
- `AJ` adjustment and `OB` opening voucher types are journals with their own number series. Existing tenants get them from "install default voucher types".
- `GET approvals` lists what is waiting; deciding stays on each item's own endpoint, so its rules still apply.

## Statement sections, period columns and trial balance options (COA-3, FS-1, TB-1)

- An income or expense group has an optional `statementSection`; a child inherits its parent's, and a group placed nowhere falls back to revenue or operating expenses, so every amount is in exactly one section. Defaults are in `rules/presets/statement-sections-default.ts`; migration `0046` applies them to existing tenants.
- `GET reports/profit-loss/sections` (`from`, `to`, `interval=month|quarter|year`, `compare=previous-year`, `branchId`, `costCentreId`). Quarters and years follow the fiscal year start. At most 24 periods (`statement-limits.ts`). Export resource `profit-loss-sections`.
- `GET reports/trial-balance` also takes `costCentreId`, `includeZero` and `compare=previous-year`, and returns a subtotal a group. A cost centre view can be unbalanced and says so (`mayNotBalance`).

## Balance sheet by schedule line and cash flow methods (FS-2, FS-3)

- `GET reports/balance-sheet/schedule` (`asOf`, `compare=previous-year`, `branchId`): a group's ledgers go to its schedule line, else its parent's, else the group's own name. The company view is the by-branch report with `by=company`.
- `GET reports/cash-flow/statement` (`method=indirect|direct`, `from`, `to`, `interval`, `compare`, `branchId`). The direct method takes the other lines of every voucher that touched a cash-class ledger. Both methods give the same opening, change and closing cash; per section they differ by the non-cash movements, shown as a memo line.
- Year-end closing journals are left out of both cash flow methods.
- Export resources `balance-sheet-schedule` and `cash-flow-statement`.

## Sales and purchase registers (REG-1, PUR-1)

- `GET registers/sales` and `GET registers/purchase` (`from`, `to`, `partyId`, `branchId`, `search`, paged): one row per posted voucher with value, tax by head, total, paid and outstanding, and totals over the whole filter. Export resources `register-sales`, `register-purchase`; the PDF holds fewer columns than CSV and Excel.
- A reversal is its own row on its own date, negated, and so is a return, so a period adds up to the sales, purchase and tax ledgers. Vouchers with tax but no tax document are listed too.
- Purchases show input credit eligibility and, with Retail on, the goods receipts (ADR 0137). Attachments hold the supplier's invoice.
- Not there yet: there is no discount column (discounts are not recorded on posted documents), and note creation from a row comes with CN-1. Unposted invoice detection is INT-2.

## Credit and debit notes (CN-1)

- `GET notes/returnable/:voucherId` and `POST notes`: a note takes back chosen items of one sales invoice or purchase bill, at that document's tax, party, branch and place of supply. Amounts are the value without tax. Migration `0047` adds the reason and the original item number.
- Tax is worked out on the running total of each item, so partial notes add up to the invoice's tax exactly. Reverse charge is reversed on both sides.
- The notes against a document can never come to more than it: the posting service checks this under a lock, so Retail's returns are counted too. A document with live notes cannot be reversed.
- What is still owed on the original is settled by the note as it posts; the rest stays unapplied for a later bill or a refund. To reverse such a note, reverse its allocation first.
- Retail bills are returned in Retail. Pages: Credit notes, Debit notes, and "new note" on a register row.
- Not there yet: approval of notes before posting. The older return entry (without a linked invoice) is unchanged.

## Receivables, payables and invoice-wise ageing (AR-1 and AP-1 views, AG-1)

- `GET receivables` and `GET payables` (`asOf`, `branchId`, `partyId`, `search`, paged): per party the open bills, overdue, receipts or payments not yet set against a bill, other entries on the party's ledger, and the balance. Open bills minus unapplied plus other equals the ledger balance. Across one branch, an allocation between branches shows in "other".
- `GET receivables/bills` and `payables/bills` (also `compareTo`): open bills with days overdue and age bucket; their total matches the ageing report for the same date. The ageing page drills down to them.
- A party's statement is its ledger export. Export resources `receivables`, `payables`, `receivable-bills`, `payable-bills`.
- Still to come: receipt or payment from the row, write-off and provision, reminders, payment batches.

## Receipt or payment from a bill (row 4b)

- `POST bills/:id/settle` (`date`, `amountMinor`, `moneyLedgerId`, `reference`): posts the receipt or payment and allocates it in one transaction under a lock on the bill. Needs `bills:update` and `vouchers:create`. Refused while that voucher kind needs approval, and for foreign-currency bills.

## Note approval and write-off (rows 3b, 4c)

- A voucher draft may hold a document (`payload.document`: a note or a write-off) instead of ledger lines. It is trial-posted and rolled back when raised, so a draft that could never post is refused at once, and checked again when it posts.
- Credit and debit notes go through approval once ticked in Settings; the direct note and sales/purchase return routes then answer 409. `POST notes/drafts` raises one.
- `POST bills/:id/write-off` always needs a second person. It debits the bad debt ledger (Settings defaults, or named in the request), credits the party control ledger and allocates to the bill. Output tax is not changed.
- Migration `accounting/0048_document_drafts.sql`.

## Supplier payment batches (row 4d, ADR 0139)

- `GET/POST payment-batches`, `GET payment-batches/:id`, `POST :id/approve|cancel|file|confirm`; page under Receivables and payables.
- Approve needs `vouchers:approve` and a different person from the one who raised it. `confirm` takes `paidOn` and `failedLineIds`.
- Migration `accounting/0049_payment_batches.sql`.

## Bad debt provision and overdue reminders (AR-2)

- `GET/PUT settings/receivable-care`: a rate per ageing bucket (basis points), the provision expense and provision ledgers, and the days overdue at which to remind. All empty by default.
- `GET receivables-provision?asOf=` shows called for, already provided and the difference; `POST` drafts a journal for the difference only, so journal approval applies. Needs access to every branch.
- The worker job `accounting-overdue-reminders` (`ACCOUNTING_REMINDER_CRON`) mails customers once per bill per stage, when Notifications is on. What is owed is read just before sending.
- Migration `accounting/0050_receivable_care.sql`.

## Match suggestions and booking a statement line (REC-1)

- `GET reconciliations/suggestions?bankAccountId=`: equal amounts within `bank_match_days` (default 3). `sure` only when neither side has another partner; nothing is applied without a click.
- `POST reconciliations/lines/:id/voucher` (`ledgerId`): posts the receipt or payment on the line's date and matches it, in one transaction. Same approval rule as typed vouchers.
- Migration `accounting/0051_bank_match_window.sql`.

## Cheque details, daily closing, cash balances (BK-1, BNK-1)

- Payments and receipts take `instrumentNo` and `instrumentDate`; the books show them with the reference.
- `GET reports/books/daily?ledgerId=&from=&to=`: opening, received, paid and closing per day with movement. Shown on the cash and bank books once a date range is set.
- Cash ledger balances are listed on the bank accounts page (not to users limited to branches).
- Migration `accounting/0052_instrument_details.sql`.

## Statement workbooks, repeated lines, transfers

- Statement import also takes `.xlsx` (same columns). `GET reconciliations/duplicates?bankAccountId=` lists lines that repeat; unmatched lines export as CSV, XLSX or PDF (`statement-lines`).
- Bank accounts carry a branch name; the page links to a contra voucher for deposits, withdrawals and transfers. Migration `accounting/0053_bank_branch_name.sql`.

## Dashboard (D-1, D-2)

- `GET reports/dashboard?from=&to=&branchId=`: income, expense, profit, the previous period of equal length, up to twelve months, receivables and payables with overdue, cash, bank and approvals waiting. Each figure comes from the service behind its own page.
- The page is the accounting module's first; cards link to their reports.

## Review fixes (2026-12-26)

- What is owed is now read per bill, not per voucher, in settlement, write-off, payment batches and reminders.
- Bank files carry decimal amounts; an exported batch cannot be cancelled.
- Settling a bill, booking a statement line and confirming a batch now obey the backdating limit and write the audit entry.
- A note or write-off is raised in one transaction with a client key, and its draft shows what it would do.

## Expense and income entries (EXP-1, INC-1)

- Routes `expenses` and `income`; endpoints `GET`, `POST`, `PUT /:id` on `accounting/expense-entries` and `accounting/income-entries`.
- An entry is a voucher draft of kind `expense` or `income` (migration `0054`). It changes no balance until posted, and posts by the same code as a direct expense or sales invoice, so tax is worked out at posting.
- Approval is set per kind in Settings. Money paid or received at once also obeys the payment or receipt switch.
- Income on credit is a sales invoice; income received at once posts a receipt voucher with output tax.
- The lists show entries made here. Expenses posted outright from Documents appear in the day book only.

## Recurring entries (RCR-1)

- A schedule is a copy of one's own journal, payment, expense or income draft (migration `0055`); route `recurring`, endpoints `accounting/recurring` with `:id/pause`, `:id/resume`, `:id/runs`.
- The worker (`ACCOUNTING_RECURRING_CRON`, hourly by default) makes one draft per due date, keyed by schedule and date, and catches up missed dates up to `ACCOUNTING_RECURRING_CATCH_UP`.
- Days are counted from the first date, so the 31st clamps in short months and returns.
- Post automatically sends the draft for approval where approval is on. A failed date is recorded and retried; later dates wait.
- It posts in its creator's name and keeps doing so until paused, so creating it needs the right to post.
- A vendor bill number gets the date appended.

## Petty cash (PC-1)

- Route `petty-cash`; `accounting/petty-cash` with `:id/replenish`, `:id/count`, `:id/counts` (migration `0056`).
- A box is a cash ledger with a float limit and a custodian. Spending is an expense entry paid from that ledger.
- A top-up is a contra that may not take the box above its float; only one may be waiting at a time.
- A count records book and counted cash; a difference is posted to the cash difference account in Settings.
- Both follow the usual approval rule for their voucher kind.

## Budgets and split templates (BUD-1, BUD-2, CC-1)

- Migration `0057`. `accounting/budgets` with `:id/submit`, `/approve`, `/reject`, `/revise`, `/variance`; the approver is never the author, and a new version replaces the approved one.
- Actual is the ledger report's own period movement for the line's account, cost centre and branch.
- A line is over once spending passes the budget's alert percentage. Alerts warn and never block.
- `accounting/cost-templates` holds percentage splits; `:id/split` divides an amount exactly.

## Pre-close checks (FY-1)

- A year close is refused, at request and at approval, while drafts dated in the year, open payment batches or recurring entries still due exist. The preview shows the counts.

## Report directory (RPT-1)

- Route `reports`: every report by category with search; one not built is listed as such.

## Cost centres at entry (CC-1)

- A ledger may name a default cost centre; a new voucher line of that ledger starts with it.
- A saved split can be applied to a line; the server allocates the amount exactly.
- A shared cost is moved with a journal: credit the ledger in the source centre, debit it split over the others. A centre's ledger is the ledger report filtered by cost centre.

## Budgets on screen (BUD-1, BUD-2)

- The author can change a draft; a line may name a cost centre and a branch; budget against actual exports to CSV.

## GSTR-2B matching (GST-2)

- Import is CSV or XLSX in our own columns, parsed in the worker; a month is replaced as a whole. The GST portal's JSON is not read: no official schema could be obtained (FAQ on tutorial.gst.gov.in publishes none).
- Match on supplier GSTIN, document type and normalised number; date and amounts within `ACCOUNTING_GSTR2B_DATE_TOLERANCE_DAYS` and `ACCOUNTING_GSTR2B_TOLERANCE_MINOR`.
- Books side is purchases dated in that month. A document that appears in a later month's statement shows as only in books, then only in 2B. Supplier credit notes match only when entered under the supplier's number.

## Input tax credit adjustments (GST-2, ADR 0141)

- Claimable input tax is listed per tax line. Reverse or reclaim part of it; each posts a journal (or waits for approval) and the tax line stays as posted.
- GSTR-3B figures do not yet include these adjustments.

## GST overview and set-off (GST-1, GST-3)

- `gst` shows output tax, reverse charge, input credit (net of adjustments) and cash by head, cumulative to the month's end less earlier set-offs.
- One live set-off per GSTIN and month, never before an already set-off later month. It posts a journal (or waits for approval); reverse charge is paid in cash.
- The set-off order is dated rule data with `verified: false`. Interest and late fees are entered, not computed. Filing is recorded by hand.
- One ledger per tax head is assumed (the most recent line's).

## TDS and TCS returns (WHT-1 to WHT-3)

- A payee's PAN is sealed with `HR_PII_KEYS` under its own purpose; only the mask and payee type are read back. It must agree with the PAN inside the party's GSTIN. Masking does not hide it where the GSTIN is shown.
- A lower-rate certificate applies to bills in its dates up to its limit, counted under the party and section lock.
- A challan pays chosen deductions with a journal; a deduction is on one live challan only. Interest and late fee are entered.
- Quarterly figures export with masked PANs. Certificates issued to payees are recorded by hand.
- Not built: deduction at payment (advances), and a return file with full PANs.

## Recurring and petty cash follow-ups

- Only its creator changes a schedule; a new frequency counts from the next date. A creator who is no longer active or may no longer post has the entry paused; a new failure is mailed to the creator once.
- A petty cash box shows its count history; its float can be changed and the box closed or reopened.

## Audit view and integration (AUD-1, INT-1, INT-2)

- `audit` is accounting's rows of the tenant trail, for owners and admins. It has no before and after values and no IP address; those need a core change.
- `integration` lists the missing base currency, voucher kinds and system ledgers, and accounting's failed events. A given-up event is queued again under the same id, so handlers that ran are skipped. Assets, retail and payroll report their own missing ledgers through `PostingSources`; entries not yet posted are counted by state.

## Advances (LA-1)

- `advances` lists unapplied payments and receipts by party with their age. Adjusting uses settlements. A refund posts the money back and closes that part of the advance in one step; it is refused where the voucher kind needs approval. Loans stay in the Loans module.

## Budget alerts (BUD-2)

- The daily reminder job mails the writer and the approver of an approved budget the first time a line passes its alert share. A revised budget can alert again. Posting is never blocked. Needs the notifications feature.

## TDS on advances

- `advances/payment` pays a supplier ahead of a bill: debit the payable with the gross, credit cash or bank with the net and the section's ledger with the tax. A later bill under that section in the same year does not count the advance again. An advance carried into the next year is not set off.

## Depreciation approval (DEP-1, in assets)

- With the setting on, a run is sent for approval instead of posted. Once approved it is posted from the depreciation page, only if it still books exactly what was approved.

## Asset events (FA-1, in assets)

- An asset in service shows its depreciation and events. A move changes place or holder within its branch. Maintenance is recorded, not posted. An impairment is posted on a day already depreciated to; there is no reversal of an impairment yet.

## Fiscal years (FY-1)

- The periods page lists each year with month and quarter lock buttons (a lock still follows lock approval). The close preview also warns about unreconciled statement lines and a non-nil opening balance ledger; these do not block.

## Reports by email (RPT-2)

- From the reports page a person asks for a report after each day, week or month. The daily job builds it with their current rights and mails it once per period. Needs the notifications feature.

## GST and period-end rules added in December 2026

All statutory figures below are rule data marked `verified: false`: an adviser signs them off before use.

- **Rates:** the installed codes are dated. 12% and 28% end and 40% begins on 22 September 2025; 3% and "Outside GST" are included. 0.25% (its halves are finer than a basis point) and compensation cess are not.
- **Equal halves:** central and state GST are rounded on their own (ADR 0144, proposed).
- **Composition** (`scheme: simplified`): sales charge no tax and nothing paid can be claimed. The scheme is locked once tax is posted.
- **Last day for credit:** a bill booked after 30 November following the year of the supplier's invoice has its tax charged to cost. Needs the country set to India in the tax settings.
- **Unpaid suppliers:** `itc?unpaid=true` lists credit on bills unpaid for over 180 days with the amount to give back. Nothing is reversed on its own.
- **Matched credit:** the set-off can leave out credit no imported GSTR-2B offers. Purchases before the first imported month are taken as checked.
- **GSTR-1** also has nil, exempt and non-GST supplies, documents issued, and debit notes (`addsToInvoiceId` on a sales invoice). **GSTR-3B** has 3.1(e), 4(A)(1) and 4(A)(2).
- **Not built:** GST on advances received (tables 11A and 11B), amendments of filed documents, credit from an input service distributor, exports with tax paid in a foreign currency.
- **MSME suppliers:** the class and agreed days are on the party's details; `bills/msme-dues` gives the last day to pay (15 days, or as agreed up to 45). Interest is not worked out.
- **Foreign bills:** `fx/revaluation` values open bills at closing rates and takes it back the next day (ADR 0145, proposed).
- **Balance sheet:** customer advances, supplier advances and overdrawn banks stand on their own side. The books are not changed.
- **Cash:** with "block negative cash" on, a payment is refused if cash would be below zero on its day or any later one.
- **Asset sales** can charge GST (`taxCodeId` on a disposal). The rule that compares it with the credit taken on the asset is left to the user.
- **Nightly check:** also compares each voucher's tax lines with its tax ledgers.
