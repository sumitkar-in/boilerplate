# ADR 0126 — INV-13: Serial and IMEI units: second number, scanning, transfers and counts

- Status: accepted
- Alignment with boilerplate: Adopted
- Date: 2026-12-25
- Deciders: Sumit
- Updates: ADR 0103 (transfers and count sheets refused tracked items)

## Context

ADR 0103 made each serial or IMEI unit a lot of quantity one. A shop selling phones also needs the second IMEI
of a dual SIM handset, entry by scanning, a history per unit, and to move and count those units.

## Decision

- `iv_lots.imei2` holds the second IMEI. It may be added later and is then fixed. An IMEI is unique across both
  columns and all IMEI items; a transaction lock on the number guards concurrent receipts.
- A unit is in one place: receiving checks its stock in every warehouse, in transit included.
- A code that is no barcode or SKU is looked up as a serial or IMEI. History is read from stock moves and
  carries no cost.
- Transfers keep one line per item and add the lots under it; value moves at each lot's own cost.
- Count sheets count tracked items unit by unit, and only for items the counter marks as counted.
- Mobile looks units up by camera or typing; it posts nothing.

## Consequences

- Numbers already received twice before this ADR are not merged.
- Lot recall and warranty tracking are still not built.
