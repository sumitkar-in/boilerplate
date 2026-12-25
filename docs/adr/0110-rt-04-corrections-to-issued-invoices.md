# ADR 0110 — RT-04: Issued invoices are corrected by new documents

- Status: accepted
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

"Invoice cancellation and editing" is requested. Posted documents are immutable.

## Options considered

1. Edit posted bills. 2. Edit drafts only; cancel and reissue after posting.

## Decision

Option 2.
- A draft that has not posted may be edited.
- A posted bill is reversed (whole) or returned (by item), then reissued under a new number. Numbers are never reused.

## Consequences for the affected modules

No update path for posted bills. Reissue should link to the bill it replaces.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
