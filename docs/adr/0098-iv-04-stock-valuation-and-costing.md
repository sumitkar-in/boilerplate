# ADR 0098 — IV-04: Stock valuation, costing and count sheets

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-13
- Deciders: product owner

## Context

Stock needs one costing rule, one writer and a way to check the books against the shelf.

## Options considered

1. Weighted average per item and warehouse, perpetual.
2. FIFO or standard cost.
3. Stock check as a direct adjustment, or as a saved count sheet.

## Decision

- Weighted average per item and warehouse. Stock going out takes `value x qty / on hand`, rounded once with the tenant's mode; taking everything takes the whole value.
- `StockService` is the only writer. Documents and moves are append-only (triggers); `iv_stock_levels` is derived from the moves by a trigger.
- A document is costed when it posts. A reversal posts the original values negated, and is refused if that would leave stock or value negative, or value with no stock.
- Negative stock is refused unless the tenant setting allows it.
- HSN, SAC and UQC masters belong to Inventory.
- Stock check uses a count sheet: editable until posted, refused if stock moved since it was drawn up, and posting creates one adjustment. It is the one draft in the module; a trigger fixes a posted sheet.

## Consequences for the affected modules

- Back-dated documents do not re-cost later ones.
- Accounting journals and the period lock joined in INV-4 (built): when the tenant has Accounting on, `StockService` posts one journal per document through `PostingService.postWithin` in the same transaction, so a locked period or an unmapped ledger role (409) rolls the stock document back. Tenants without Accounting keep stock-only behaviour.
- Journal per type, value = net change in stock value: opening Dr Inventory / Cr Opening balance; receipt Dr Inventory / Cr Stock received not billed; issue Dr Cost of goods sold / Cr Inventory; consumption Dr Stock consumed / Cr Inventory; adjustment Dr or Cr Inventory against Stock gain or loss. A reversal is the mirror journal. The five new system ledger roles (`inventory`, `stock_received_not_billed`, `cost_of_goods_sold`, `stock_consumption`, `stock_adjustment`) are tenant settings; existing tenants get them by installing the default chart again.
- `iv_documents.voucher_id` links a document to its voucher. Documents posted before the link have none, so `GET inventory/reports/stock-reconciliation` shows them as a difference until an opening journal is posted for them.

## Links

[Inventory plan](../modules/inventory-module.md), [ADR 0090](0090-iv-02-accounting-inventory-link.md)

## Transfers (INV-5)

- A transfer is dispatched when created and received by one or more GRNs. Dispatch takes stock out of the source at its average cost into the single in-transit warehouse (created on first use); a GRN takes what arrived into the destination and writes off what is short at the same average. The last GRN takes exactly the value left, so no minor unit is lost.
- Journals: dispatch posts in the source branch (Dr Stock in transit, Cr Inventory); a GRN posts in the destination branch (Dr Inventory, Dr Stock gain or loss for a shortage, Cr Stock in transit). The reconciliation report checks stock on the shelf against Inventory and stock in the in-transit warehouse against Stock in transit.
- Transfer documents cannot be reversed; the way back is a return transfer. Transfers between branches under different tax registrations are refused until tax documents exist (T-178).
