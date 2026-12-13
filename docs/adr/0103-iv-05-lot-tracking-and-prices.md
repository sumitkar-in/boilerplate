# ADR 0103: Item prices and lot tracking (batch, serial, IMEI, expiry)

Status: accepted

## Context

Retail needs a purchase and a sale price on each item, stock that can be traced to a batch, a serial number or an IMEI, and a view of what is about to expire. Stock was held per item and warehouse only, so a sale could not say which unit left or what that unit cost.

## Decision

- Items carry `purchase_price_minor` and `sale_price_minor` (defaults used when buying and selling; the lot's own price wins when a lot is chosen) and `tracking`: `none`, `batch`, `serial` or `imei`. `has_expiry` is allowed with `batch` only and makes the expiry date mandatory on every lot. Tracking cannot change once the item has had stock.
- A lot (`iv_lots`) is one batch number, or one serial or IMEI, of one item, with its own purchase cost, sale price, expiry and manufacture dates and tenant-defined extra fields (`attributes` jsonb, validated against `iv_lot_fields`, never free keys). Lot numbers are unique per item, case-insensitively. Serial and IMEI lots hold one unit; an IMEI must be 15 digits and pass the Luhn check.
- Stock levels stay per item and warehouse (valuation, reconciliation and reports are unchanged). `iv_lot_levels` adds the lot dimension for tracked items, maintained by the same trigger that maintains the item level, from `iv_stock_moves.lot_id`. The two always move together, so the stock-to-ledger reconciliation still holds.
- Costing: untracked items keep weighted average. A tracked item is costed by the lot sold: an issue takes the lot's own average (its cost), and the item level moves by the same value. Stock coming in must name the lot and carries its cost.
- A line for a tracked item must name a lot: receipts, openings and gains create or top up the lot by number; issues, consumptions and losses name an existing lot with enough on hand. Transfers and count sheets refuse tracked items for now (409), so lot levels cannot drift.
- Near expiry: `GET /inventory/reports/near-expiry` lists lots with stock expiring within `iv_settings.near_expiry_days` (default declared in the table, 30) or an asked window, with days left, quantity and value; expired lots are flagged. It has a PDF and a CSV export in the worker.
- Selling suggests first expiry, first out and refuses expired lots; a tenant admin can allow expired sales is not offered (expired stock is written off by an adjustment).

## Consequences

- Retail purchase lines carry the lot to create at GRN time; retail bill lines carry the chosen lot and default their price to the lot's sale price.
- Transfers and counts of tracked items, lot recall, and warranty tracking are not built.
- Tenants run `pnpm migrate:module inventory` and `pnpm migrate:module retail`.
