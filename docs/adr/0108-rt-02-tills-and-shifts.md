# ADR 0108 — RT-02: Retail tills, shifts and cash close

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

The counter records payments but not who held the cash drawer. Cash sales and cash refunds cannot be reconciled with counted cash. Held bills live in one browser.

## Options considered

1. Day report only (today). 2. Shift per terminal inside `retail`. 3. Cash management inside `accounting`.

## Decision

Option 2.
- `retail_terminals`, `retail_shifts`, `retail_cash_movements`, `retail_held_bills`; `shift_id` on `retail_bills` and `retail_returns`.
- Expected cash = opening + cash sales - cash refunds + cash in - cash out.
- One open shift per terminal (partial unique index). A closed shift and its movements never change.
- Cash movements and the over/short amount post through `PostingService`, in the same transaction as the retail row. Ledgers come from `retail_settings`.
- An exchange is a sales return and a new bill linked by one exchange id, posted together.

## Consequences for the affected modules

`retail` gains tables, permissions and screens. `accounting` is used only through its services. Whether a sale needs an open shift is a tenant setting.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
