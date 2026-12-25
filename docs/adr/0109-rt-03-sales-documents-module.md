# ADR 0109 — RT-03: Quotations and orders live in a sales module

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-24
- Deciders: Sumit

## Context

Quotation, proforma, sales order, delivery challan and purchase order are requested. `docs/modules/ACCOUNTING.md` lists proforma and delivery note as accounting document types. `retail` is a counter.

## Options considered

1. Extend `retail`. 2. Extend `accounting`. 3. New `sales` module owning non-posting documents.

## Decision

Option 3 (recommended, open).
- `sales` owns documents that do not post to the books. Document types and mandatory fields follow the accounting rule packs.
- Conversion to an invoice or bill goes through the exported service of `accounting` or `retail`.
- Purchase orders belong to the same module until a purchasing module is justified.

## Consequences for the affected modules

New feature key, permissions and numbering series. Needed before plan phase 2.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
