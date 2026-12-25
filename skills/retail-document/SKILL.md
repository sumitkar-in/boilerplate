---
name: retail-document
description: Use when adding or changing a retail document that moves money or stock (bill, purchase, goods receipt, return, exchange).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# retail-document

## Steps

1. Read ADR 0101 and `skills/handle-money`.
2. DTO: money as minor-unit strings, idempotency key. Distinguish "no tax" from "tax not specified".
3. Add a `preview` endpoint that computes totals without writing.
4. In one transaction: number with `NumberingService`, post with `PostingService.postWithin`, move stock with `StockService.postWithin`, save the rows.
5. Check branch access on reads and lists as well as writes.
6. Guard with `retail:<document>:<action>` permissions.
7. Web: server totals only, strings through `useTranslation()`.

## Rules

- Posted documents are immutable; corrections are new documents (ADR 0110).
- Never write accounting or inventory tables directly.

## Tests

- Unit tests for totals and allocation; e2e for balanced books, stock, replay of the same key, and refusal leaving nothing behind.
