---
name: add-financing-instrument
description: Use to add or change loans, mortgages, credit lines and deposits (fixed, recurring, security, margin): terms, schedules, accruals, postings and reports via apps/api/src/core/finance-math.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-financing-instrument

## Inputs

- Instrument type and side
- Principal, currency, dates
- Rate (fixed/floating, compounding, day count)
- Repayment type and frequency
- Fees, moratorium, collateral, covenants
- Ledger mapping

## Steps

1. Pick the repayment or deposit model from docs/modules/ACCOUNTING.md (financing); never write schedule maths outside `apps/api/src/core/finance-math`.
2. Generate the schedule; check the final row clears to exactly zero (or reaches maturity value).
3. For rate resets, prepayments or restructures create a new schedule version from the change date.
4. Post through events + `PostingService` with idempotency key = instrument + row + version.
5. Add golden cases (zero rate, leap year, compounding frequencies, premature closure).

## Files touched

- `apps/api/src/core/finance-math/*`
- `apps/api/src/modules/accounting/financing/*`

## Rules

- Never edit past schedule rows.
- Interest uses the instrument's day-count convention; rounding per docs/architecture/MONEY.md.

## Tests

- Property: schedules close exactly; golden fixtures.

## Done when

- [ ] Instrument visible in registers; reminders scheduled.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
