# Inventory module plan: item master, tax per item, stock and branch transfers

Status: **plan only, nothing built.** Needs the user's confirmation (decisions in section 11) before any generator or code, per `docs/DELIVERY-PLAN.md`. Feature key `inventory`, default off. Valuation and costing follow `docs/PLAN.md` (inventory row and cost formulas) and `docs/modules/ACCOUNTING.md`; money rules are `docs/architecture/MONEY.md`.

## 1. Scope

In: item master (goods and services), units of measure with conversions, categories, per-item tax classification, warehouses under branches, an append-only stock ledger, receipts, issues, adjustments, opening stock, **branch-to-branch transfers with an in-transit step**, valuation (weighted average), stock reports, reorder levels, posting to Accounting, CSV import/export.

Out of v1 (later, each its own task): batch, serial and expiry tracking, FIFO and standard cost, price lists and discounts, bundles/BOM and manufacturing, purchase orders and sales orders (documents before invoices), landed cost, barcode scanning, multi-company, branch-scoped user access, demand forecasting.

## 2. Dependencies and order

| Needs | Why |
|---|---|
| Phase 0 `core/money`, `core/events`, `core/numbering` (done) | integer money, outbox events, gapless document numbers |
| Accounting T-172 posting, T-173 period locks (done), invoices (done) | stock value must post to the books atomically; stock documents obey the period lock |
| **Accounting T-178 tax lines** (not built) | per-item tax uses the dated tax rule data and determination pipeline from `docs/modules/TAX.md`. Until T-178 lands, an item only stores its tax classification code; no tax is calculated |
| A `branches` entity | warehouses belong to branches; HRMS, Accounting and CRM will reference it later |

Build order inside the module follows the repo rule: contracts, migrations, API, web, worker. Tax per item is the **last** API PR because it depends on T-178.

## 3. Module boundaries (decision needed, needs an ADR before code)

- **Branches in `core/org` (ADR 0089, accepted):** the planned always-on `org` module is not possible, because a module's tables exist only in tenants that enabled it. `branches` is a core tenant table (like `event_outbox`) with `BranchesService` in `apps/api/src/core/org/`. Inventory, HRMS and Accounting reference a branch by id through that service. Rejected: a gated `org` module (ordering and 404s) and `branches` inside `inventory` (HRMS would depend on a business module).
- **Accounting does not import inventory, and inventory does not import accounting internals.** Accounting's `index.ts` exports `PostingService` (already how CRM and Payroll will reach it). Inventory calls it **inside its own transaction** (`postWithin(tx, ...)`) so a stock movement and its journal commit or roll back together. The reverse direction (invoices with item lines) goes through ports defined in accounting's `index.ts` (`ItemCatalogPort`, `StockPort`) that inventory implements and registers at start-up, so accounting never imports inventory. Alternative: asynchronous events like Payroll to Accounting; rejected here because stock and books would drift between the event and its consumer. This is a boundary change: write the ADR first (`skills/write-adr`).
- Cross-module notifications still use outbox events: `inventory.item.created`, `inventory.stock.adjusted`, `inventory.transfer.dispatched`, `inventory.transfer.received`, `inventory.stock.low`.

## 4. Data model (schema per tenant, `iv_` prefix, quantities and money as integers)

Quantities are **scaled integers**, never floats: `qty_scale` per unit (0 to 4 decimal places) and `bigint` stored values; unit conversions are integer ratios (`numerator / denominator`). Amounts are `bigint` minor units with a `char(3)` currency (base currency only in v1, same as bills).

| Table | Purpose | Notes |
|---|---|---|
| `branches` (core tenant table, `core/org`) | code, name, address, optional tax registration reference, is_active | unique code, case-insensitive |
| `iv_uoms` | code, name, `qty_scale` | e.g. PCS 0, KG 3 |
| `iv_uom_conversions` | item_id, from_uom, to_uom, numerator, denominator | per item; used for purchase unit vs stock unit |
| `iv_categories` | tree; default ledger mapping for its items | cycle check like the group tree |
| `iv_items` | sku (unique, case-insensitive), name, description, kind (`goods` or `service`), `is_stocked` (goods only), base uom, category, barcode, `sale_price_minor`, `purchase_price_minor`, reorder level and quantity, `track_negative` override, is_active | prices are defaults for entry forms only; the posted document carries the real price |
| `iv_item_accounts` | item or category to ledgers: inventory asset, cost of goods sold, income, purchase or expense, stock adjustment | resolved item first, then category; a stocked item must resolve all of them |
| `iv_item_tax_codes` | item_id, `tax_code`, `price_includes_tax`, `effective_from`, `effective_to` | **dated**; a change adds a row, history is never edited. Holds a classification code only, never a rate |
| `iv_warehouses` | branch_id, code, name, is_default, is_transit | a branch has one or more; one virtual **in-transit** warehouse per tenant |
| `iv_documents` | type (`opening`, `receipt`, `issue`, `adjustment`, `transfer`), number (gapless per type through `core/numbering`), document date, branch, narration, source (type, id), idempotency key, request hash, `reversal_of_id`, created_by | append-only like vouchers; corrections are reversal documents |
| `iv_stock_moves` | document_id, line_no, item_id, warehouse_id, `qty_delta` (signed), `value_delta_minor`, move_date, kind (`in`, `out`, `valuation_adjustment`) | **append-only, enforced by triggers** (UPDATE, DELETE, TRUNCATE blocked), balanced per transfer and costed at posting time |
| `iv_stock_levels` | item_id, warehouse_id, `qty_on_hand`, `value_minor` | **maintained by a trigger on `iv_stock_moves`** so no writer can bypass it; it is the lock anchor for concurrency (`FOR UPDATE`) and a cache. The moves are the source of truth; a nightly verifier compares the two |
| `iv_transfers` | document_id of the dispatch, from branch and warehouse, to branch and warehouse, status, dispatched and received dates | state machine, see section 7 |
| `iv_transfer_lines` | item_id, qty_sent, qty_received, qty_short, unit value at dispatch | received plus short never exceeds sent |
| `iv_transfer_events` | transfer_id, status, actor, at, reason | append-only status log, so the transfer row itself needs no history |
| `iv_settings` | valuation method (`weighted_average`), allow negative stock (default false), stock lock date | one row |

No drafts in v1: a draft is a mutable table, so it needs its own spec. Transfers are the exception, and only because their lifecycle is modelled as an append-only event log.

## 5. Per-item tax

- An item carries a **tax classification code** (for example a goods or services classification code) plus a **price-includes-tax** flag, in the dated `iv_item_tax_codes` table. It never stores a rate.
- Rates, rate classes, thresholds and place-of-supply rules live in the dated, versioned **rule data** that T-178 adds (`add-tax-type`). The determination pipeline in `docs/modules/TAX.md` section 3 takes `(date, supplier registration, customer registration, ship-from, ship-to, line classification code, price, quantity)` and returns the tax lines. Presets stay **planning defaults until an adviser signs off**.
- Each persisted tax line snapshots `(tax_type, component, rate class, rate in basis points, base, amount, rule_set_version)`, so changing an item's class or a rate later never alters a posted document.
- Services (`kind = service`) have a tax code but no stock.
- Item-level overrides (exempt, zero-rated, reverse charge, blocked input credit) are modelled as rate classes in rule data, not as flags in code.
- **Money rounding:** exactly one rounding point per line, `line_amount = round_half_even(qty_scaled x unit_price_minor / 10^scale)`, tax computed per rule on the rounded base, any residue allocated exactly (largest remainder) as in `core/money`. Pure code with unit tests.

## 6. Stock engine and valuation

- **Single writer:** `StockService.post(tx, document)` is the only code that inserts documents and moves, exactly like `PostingService`. It enforces: period or stock lock date, idempotency key plus request hash (replay returns the original, a changed payload under the same key is 409), item is stocked, warehouse active, negative-stock rule, and writes the journal through accounting in the same transaction.
- **Weighted average, perpetual, per item and warehouse (v1).** Receipt: `value_in = amount`. Issue: `value_out = round(value_on_hand x qty_out / qty_on_hand)`, and an issue of the whole quantity takes the whole value, so no residue is ever left behind. Any rounding residue becomes an explicit `valuation_adjustment` move, never an edit of a posted move (as in `docs/PLAN.md`).
- **Costing time:** an issue is costed at the average **at the moment it posts**. Back-dating is limited by the stock lock date (reusing the accounting `locked_through` rule): a document dated on or before it is refused. Re-costing history on back-dated entries is a FIFO-era problem and is out of v1.
- **Negative stock:** refused by default (database `CHECK` on `iv_stock_levels` plus service check). `allow negative` is a tenant setting; when on, the shortfall issues at the last known average.
- **Concurrency:** lock the affected `iv_stock_levels` rows in a fixed order (item id, then warehouse id) before reading or writing, so two issues cannot oversell and a transfer touching two warehouses cannot deadlock.
- **Opening stock:** an `opening` document debits inventory and credits an opening-balance ledger; allowed once per item and warehouse unless reversed.
- **Adjustments:** a count variance or damage is an `adjustment` document: gain `Dr Inventory, Cr Stock adjustment`, loss the reverse, valued at the average.

## 7. Branch transfers (two-step, in transit)

1. **Request (optional):** an event-logged request from the receiving branch; no stock effect.
2. **Dispatch:** from a source warehouse. Moves out of the source at its average cost into the **in-transit warehouse**. Journal: `Dr Stock in transit (asset), Cr Inventory` at that cost. Status `dispatched`.
3. **Receive (partial allowed):** moves from in-transit into the destination warehouse. Journal: `Dr Inventory, Cr Stock in transit`. Quantity received plus quantity short never exceeds quantity sent. A shortage or damage on receipt is posted as a loss (`Dr Transit loss, Cr Stock in transit`) with a reason. Status `partially_received`, then `received`.
4. **Cancel:** only before dispatch. After dispatch the only way back is a return transfer (a new transfer in the opposite direction), because posted documents are immutable.
5. **Cost:** the destination takes the dispatch value, so the destination average moves with the source cost; there is no markup in v1.
- The in-transit warehouse is why a transfer is safe if it is never received: the value stays visible in the books as an asset and in the **in-transit report**, not lost.
- **Tax between branches (decision needed):** if both branches share one tax registration, a transfer has no tax. If they are separate registrations (for example different regions), the move may be a taxable supply between registrations and needs a tax invoice or delivery document with tax lines. That is decided by T-178 determination from the two registrations, not by a flag in inventory code. Until T-178 exists, a transfer between branches with different registrations is **refused** rather than posted untaxed.
- **Books by branch (decision needed):** v1 keeps one set of books. To report a branch-wise trial balance later, add a nullable `branch_id` to `ac_vouchers` now (a header column on an append-only table is easy to add now and impossible to backfill later). It joins the request hash only when present, as bills did.

## 8. Accounting integration

| Event | Journal |
|---|---|
| Purchase invoice with stocked items | `Dr Inventory (per item account), Dr Input tax (T-178), Cr Vendor payable` plus a goods receipt at purchase cost |
| Sales invoice with stocked items | the existing receivable, income and tax voucher, plus a **separate COGS voucher** in the same transaction: `Dr Cost of goods sold, Cr Inventory` at the average cost |
| Adjustment, opening stock, transfer | as in sections 6 and 7 |
| Reversal | reverses the stock moves and the journal together |

- The invoice DTOs gain optional item lines: `{ itemId, quantity, unitPriceMinor }` next to the current `{ ledgerId, amountMinor }` lines. The server resolves the income or expense ledger, tax code and stock effect from the item, so the client no longer chooses the ledger for item lines.
- **Tie-out (tested):** total stock valuation per inventory ledger equals that ledger's closing balance, as ageing ties to the party ledger. A nightly verifier compares `iv_stock_levels` with the sum of moves and with the ledger.

## 9. API surface (all behind `@RequireFeature('inventory')`, DTO-validated, tenant context from auth only)

Items, categories, UoMs and conversions, item tax codes, item accounts, warehouses (CRUD through generators); `POST inventory/receipts`, `issues`, `adjustments`, `opening`, `documents/:id/reverse`; `POST inventory/transfers`, `transfers/:id/dispatch`, `transfers/:id/receive`, `transfers/:id/cancel`; reports `GET inventory/reports/stock-on-hand`, `stock-ledger` (item card with running quantity and value), `valuation?asOf`, `reorder`, `in-transit`, `transfer-register`. Lists use `ListQueryDto` with server-side paging. CSV import and export for items, opening stock and stock-on-hand run in the BullMQ worker.

**RBAC resources:** `items`, `categories`, `uoms`, `warehouses`, `documents`, `transfers`, `reports`, `settings`. Admin all; member reads and creates documents and transfers; viewer reads. A core migration grants these to existing tenants' system roles, and the `permissions.spec.ts` guard must pass (the series incident). Branch-scoped access (a user limited to some branches) is a v2 task.

## 10. Web (UI pages come from the `page-view-*` skills; the user picks per page)

Items (table-list, form with Tax, Units, Accounts and Stock tabs), categories and units (settings), branches and warehouses (table-list), stock on hand and stock ledger (report), adjustments and receipts (form), **transfers** (table-list with a status filter, a detail page with dispatch and receive actions, kanban optional), in-transit and reorder reports. All text through `useTranslation()`, lists on `AdvancedDataTable`, money with `MoneyInput` and `decimalToMinor`, quantities with a new shared `QuantityInput` (scaled integers) in `ui-common`, pages built from `PageShell` and `AsyncBoundary`.

## 11. Decisions I need from you before I start

1. **Branches home:** confirmed as an always-on `org`; on inspection it becomes `core/org` (ADR 0089), because modules cannot be always-on. Needs your OK, plus the table spec below.
2. **Valuation:** weighted average per item and warehouse first, FIFO and standard cost later (recommended)?
3. **Negative stock:** refuse by default with a tenant setting (recommended)?
4. **Batch, serial and expiry:** left for v2 (recommended), or needed now?
5. **Transfers:** two-step with an in-transit warehouse (recommended) or an instant move?
6. **Inter-branch tax:** refuse transfers between different registrations until T-178, then follow determination (recommended)?
7. **Branch dimension in the books:** add nullable `branch_id` to `ac_vouchers` now (recommended) or keep company-wide books only?
8. **Accounting link:** synchronous through exported services and ports (recommended, atomic) or asynchronous events?
9. **Item lines on invoices:** add `itemId, quantity, unitPriceMinor` to the existing invoice endpoints (recommended), or a separate documents module?

## 12. PR plan (one task per PR, behind the `inventory` flag, gate `pnpm lint && pnpm build && pnpm --filter api test` plus e2e on every PR)

| PR | Content | Tests |
|---|---|---|
| INV-0 | ADRs 0089 to 0091; contracts: `inventory` feature key, `org` and `inventory` permissions (all actions up front), default roles; core role-grant migrations 0011 and 0012 | role-migrations and permissions specs |
| INV-1 (done) | `core/org`: `branches` table in `drizzle/tenant/0003_*.sql` and `tenant-schema.ts`, `BranchesService`, controller (needs table-spec confirmation) | e2e CRUD, uniqueness, tenant isolation |
| INV-1b (done) | Accounting: nullable `branch_id` on `ac_vouchers` (migration `0008`, no FK, hashed only when present; ADR 0091), validated through `BranchesService` | pinned request hash unchanged; e2e |
| INV-2 | UoMs, conversions, categories, items, item accounts, item tax codes (dated, no calculation yet); pure `domain/quantity.ts` | unit: scaled quantity, conversion round trip, exact line amount, property tests; e2e |
| INV-3 | Warehouses, `iv_documents`, `iv_stock_moves` with append-only triggers, `iv_stock_levels` trigger and check, `StockService`, weighted-average pure code, opening stock, adjustments | unit: valuation (issue-all exact, residue move, property: value conserved); e2e: negative stock, concurrency (two issues, one succeeds), idempotency, lock date, triggers |
| INV-4 | Accounting ports and journals: receipts and issues with COGS, reversal; item lines on invoices; tie-out | e2e: stock valuation equals ledger, reversal restores both |
| INV-5 | Branch transfers: dispatch, partial receive, shortage, cancel, in-transit report, event log | e2e: lifecycle, race (two receivers), quantity caps, in-transit nets to zero, refusal across registrations |
| INV-6 | Stock reports, reorder, verifier job, `inventory.stock.low` event | unit and e2e |
| INV-7 | Per-item tax lines (after T-178): determination integration, tax lines snapshot, price-inclusive pricing | unit on tax maths; e2e |
| INV-8 | Web: items, setup, warehouses, stock reports | typecheck, lint |
| INV-9 | Web: documents and transfers | typecheck, lint |
| INV-10 | Worker CSV (items, opening stock, stock on hand), k6 scenario, `pnpm generate:grafana-dashboard --module=inventory`, this doc turned into the status doc | k6 inspect |

Generator commands (shown for confirmation, not run). `generate:module` already creates the module folder, so `generate:crud --module=<existing>` fails with "already exists"; use `generate:model` for every table after it. Branches are not a module: they are a core table and service written by hand, following `core/numbering` and `core/events`, with the controller modelled on a generated one. Inventory: `pnpm generate:module --name=inventory --label="Inventory"`, then `pnpm generate:model --module=inventory --prefix=iv --migration=<file> --model=<uom|category|item|warehouse> "--fields=..."` for each reference table. Documents, moves, levels, transfers and reports are hand-written (append-only and trigger-backed), like vouchers.

## 13. Risks

- **Backdated entries and costing:** blocked by the stock lock date in v1; re-costing arrives with FIFO.
- **Valuation drift:** prevented by exact issue-all, explicit valuation-adjustment moves, the trigger-maintained levels table and the nightly verifier.
- **Deadlocks:** fixed lock order (section 6).
- **Quantity precision:** scale per unit and integer ratios; a conversion that does not divide exactly is refused or rounded once, by rule.
- **Tax correctness:** none is hard-coded; every rate is dated rule data marked as a planning default until an adviser verifies it.
- **Table growth:** `iv_stock_moves` is append-only; partitioning by month is a later option and needs no change to the API.
- **Boundary creep:** if the ADR rejects the ports, section 8 becomes an event consumer and the tie-out test becomes the safety net.
