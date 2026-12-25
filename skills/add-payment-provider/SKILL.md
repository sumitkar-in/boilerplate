---
name: add-payment-provider
description: Use when adding a payment gateway, QR or payment link provider, or its webhook. Follows ADR 0111, which is still proposed.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-payment-provider

## Steps

1. Get explicit user sign-off for any unauthenticated webhook route, and credentials for the provider.
2. Implement the `PaymentPort` adapter (`skills/add-adapter`); keep provider types inside it.
3. Store secrets sealed per tenant; never in code, seeds or logs.
4. Webhook: verify the signature on the raw body, store by provider event id, process in the worker, only move state forward.
5. Money posts through `PostingService` with an idempotency key.

## Tests

- Bad signature refused, replayed event ignored, out-of-order event, amount or currency mismatch refused.
