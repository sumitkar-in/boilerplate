# ADR 0090 — IV-02: Accounting and inventory are linked synchronously through ports and a registry

- Status: accepted
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Stock movements must post to the books atomically: a receipt, issue, adjustment or transfer and its journal commit or roll back together. Invoices also need item lines (price, quantity, tax code, income and cost ledgers, a stock effect), and those facts belong to inventory. Modules never import each other's internals; Payroll reaches Accounting by event.

Today `apps/api/src/modules/accounting/index.ts` exports only `AccountingModule`, `AccountingService` and `accountingMeta`. `PostingService` is not exported. Only `PostingService.post()` writes the audit entry; callers of `postWithin(tx, ...)` must write their own after their transaction commits.

## Options considered

1. **Asynchronous events (Payroll style).** Decoupled, but stock and books can disagree between the event and its consumer, and a failed consumer leaves a stock movement with no journal.
2. **`AccountingModule` injects providers from `InventoryModule`.** Inventory must import `AccountingModule` for `PostingService`, so the two modules would import each other: a circular Nest dependency.
3. **Synchronous ports with a registry.** Accounting exports `PostingService` and an `AccountingPortsRegistry` plus the port types. Inventory imports `AccountingModule`, calls `postWithin(tx, ...)` inside its own transaction, and registers its `ItemCatalogPort` and `StockPort` implementations in the registry from `onModuleInit`. Accounting never imports inventory.

## Decision

Option 3.
- Add to accounting's `index.ts`: `PostingService`, `AccountingPortsRegistry`, `ItemCatalogPort`, `StockPort` and their types.
- `ItemCatalogPort.resolve(tenant, itemIds)` returns, per item, the income, expense, inventory and cost-of-goods ledgers, the tax code, and whether it is stocked. `StockPort.receive` and `StockPort.issue(tx, ...)` write the stock side inside the invoice's transaction and return the cost.
- **Registration is not enablement.** Nest loads every module for every tenant, but features are per tenant. An invoice with item lines first checks that the tenant has the `inventory` feature on and returns 409 if it does not, or if no port is registered.
- Invoices without item lines are unchanged. The existing `{ ledgerId, amountMinor }` lines keep working.
- A caller of `postWithin` writes its own audit entry after its transaction commits; ids only, never amounts.

## Consequences for the affected modules

- Accounting grows a small public surface and a registry; inventory depends on accounting, not the reverse.
- Stock and journal cannot diverge. A tie-out test (stock valuation equals the inventory ledger balance) and a nightly verifier guard it.
- If this proves too coupled, the ports can be re-implemented over events behind the same interfaces without changing callers.

## Links

[docs/modules/inventory-module.md](../modules/inventory-module.md) section 8, [ADR 0089](0089-iv-01-branches-in-core-org.md)
