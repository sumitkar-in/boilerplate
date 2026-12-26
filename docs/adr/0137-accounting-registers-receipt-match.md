# ADR 0137 — AC: Registers read the ledgers, and Retail tells them what has arrived

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-26
- Deciders: Sumit (to accept)

## Context

The purchase register must show how much of a purchase has been received. Goods receipts belong to Retail, which
imports Accounting, so Accounting cannot import Retail.

## Options considered

1. Accounting reads Retail's tables. Breaks the module boundary, and the tables do not exist for every tenant.
2. A domain event that copies receipt status into Accounting. A second copy that can drift, for one column.
3. Accounting declares a registry; Retail registers a provider in it (the pattern of ADR 0090).

## Decision

Option 3. `ReceiptMatchRegistry` is exported by Accounting. Retail's provider takes a page of voucher ids and
returns receipt numbers and a status, and returns nothing for a tenant without the `retail` feature. There are no
purchase orders, so this is a purchase-to-receipt match, not a three-way match.

## Consequences for the affected modules

Accounting has no new dependency. Without Retail the column is empty. The worker imports both modules, so exports
carry the column too.

## Links

ADR 0090, `docs/modules/accounting-pages-plan.md` (PUR-1).
