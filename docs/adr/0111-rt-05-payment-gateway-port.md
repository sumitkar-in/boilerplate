# ADR 0111 — RT-05: Online payments go through PaymentPort

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-24
- Deciders: Sumit

## Context

QR, payment links and gateway collection are requested. `docs/PLAN.md` already designs `PaymentPort` and `webhook_inbox` for plan billing.

## Options considered

1. Call one provider directly from `retail`. 2. A shared port with adapters.

## Decision

Option 2.
- `PaymentPort` with a manual and a none adapter first; a provider adapter needs credentials from the user.
- Webhooks are verified by signature, stored idempotently by provider event id, and processed in the worker. State only moves forward.
- A webhook route is unauthenticated and needs explicit user sign-off before it is added.

## Consequences for the affected modules

Secrets are per tenant and sealed like SMTP passwords. Nothing is built before sign-off.

## Links

[Retail module](../modules/retail.md) · [Checklist](../modules/retail-checklist.md)
