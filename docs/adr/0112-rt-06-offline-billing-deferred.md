# ADR 0112 — RT-06: Offline billing is deferred

- Status: superseded by [0123](0123-rt-06-offline-sales-outbox.md)
- Alignment with boilerplate: Deferred
- Date: 2026-12-24
- Deciders: Sumit

## Context

Offline POS is requested. Numbering, tax, stock checks and posting run on the server, and numbers are gapless.

## Options considered

1. Full offline posting. 2. Offline drafts, posted on reconnect. 3. Online only.

## Decision

Option 3 for now.
- Revisit with option 2: drafts and held bills offline, numbered and posted only by the server.

## Consequences for the affected modules

No offline numbering or local books. A later ADR must cover stock shortfall and price or tax changes between sale and sync.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
