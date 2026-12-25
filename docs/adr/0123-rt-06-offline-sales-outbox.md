# ADR 0123 — RT-06: Offline billing through a sales outbox

- Status: proposed
- Alignment with boilerplate: Extends
- Date: 2026-12-25
- Deciders: Sumit
- Supersedes: 0112

## Context

The counter must keep selling through a lost connection. Numbering, tax, stock and posting run only on the
server, and bill numbers are gapless.

## Options considered

1. Offline numbering and local books: two sources of truth, duplicate or gapped numbers. Rejected.
2. Keep the sale on the device and let the server bill it on reconnect. Chosen.
3. Online only: what 0112 did.

## Decision

- The browser keeps the exact request and its idempotency key, per company and user, and sends it later.
  The server replays a key it has seen, so nothing is billed twice.
- Only sales that need no server arithmetic: walk-in, paid in full, whole quantities, prices that include
  any tax, no batch or serial items, no coupon, points, held or replaced bill. No customer data is kept.
- The server still decides. If its total differs from the money taken, or a limit or stock rule refuses, the
  sale is not posted and is listed as needing attention.
- The customer gets a provisional slip marked "not a tax invoice".
- The register cannot be closed from a device that holds unsent sales.
- The queue is in localStorage; volumes are a few sales of a few kilobytes.

## Consequences for the affected modules

- The invoice number and posting happen at sync, dated the day of sale. An accountant must confirm this is
  acceptable for GST.
- Covers a connection lost while the page is open. Reloading or signing in without a connection does not work.
- Clearing browser data loses unsent sales. Another device does not see them, so its register can be closed.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
