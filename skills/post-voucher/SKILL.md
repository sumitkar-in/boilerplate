---
name: post-voucher
description: Use whenever any module needs to create accounting entries (sales, purchases, payroll journals, depreciation, asset disposal, FX revaluation).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# post-voucher

## Inputs

- Source document
- Ledger mapping

## Steps

1. Emit outbox event from the source module; accounting consumer builds voucher lines.
2. Call `PostingService.post()` with idempotency key = source id + version.
3. Use `allocate()` for any split across lines/dimensions.
4. Never write ac_vouchers directly.

## Files touched

- `apps/api/src/modules/accounting/handlers/*`

## Rules

- Single posting path; posted vouchers immutable; corrections via reversal.

## Tests

- Replay posts nothing; voucher balances.

## Done when

- [ ] Source document links to voucher.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
