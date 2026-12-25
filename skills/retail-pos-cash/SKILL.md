---
name: retail-pos-cash
description: Use when working on POS terminals, shifts, cash movements, held bills, exchanges or day-end cash close. Follows ADR 0108, which is still proposed.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# retail-pos-cash

## Before you start

Confirm ADR 0108 is accepted. Use `skills/code-generation` for new entities and `skills/handle-money` for amounts.

## Rules

- Expected cash = opening + cash sales - cash refunds + cash in - cash out. Keep it a pure function in `retail/domain/`.
- One open shift per terminal, enforced by a partial unique index.
- Closed shifts and posted movements never change.
- Ledgers for movements and over/short come from `retail_settings`; post through `PostingService`.
- Held bills hold customer data: flag as PII, scope by terminal and branch, never log.

## Tests

- Expected cash with refunds and movements; second open shift refused; write on a closed shift refused; over/short posts and balances.
