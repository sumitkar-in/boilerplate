---
name: handle-money
description: Use whenever code, SQL, API contracts, UI or tests touch monetary amounts, prices, tax, discounts, proration, payroll pay, FX, balances, invoices or ledgers. Enforces integer minor units, explicit rounding, exact allocation and currency safety via apps/api/src/core/money so money is never wrong by even one minor unit.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# Handle money correctly

Money bugs are silent and cumulative. This skill is mandatory for any change that creates, transforms, stores, transmits or displays an amount. The contract is `docs/architecture/MONEY.md` (rules M1–M20); this file is the working procedure.

## Before you write code

1. List every amount the change touches and, for each, write down: **currency source**, **rounding mode + level** (and which rule set provides it), **who receives any residual** when splitting.
2. Search for an existing helper in `apps/api/src/core/money`, `apps/api/src/modules/accounting/domain/tax`, `apps/api/src/modules/accounting/domain`, `apps/api/src/core/finance-math`, `apps/api/src/modules/payroll/domain`. Never re-implement allocation, proration or tax extraction.
3. If a rate, threshold or rounding rule is statutory, it must come from a dated rule set (`apps/api/src/core/rules-runtime`), not a constant.

## Rules (short form)

- Amounts are `Money { minor: bigint; currency }`. Never `number`, `parseFloat`, `toFixed`, `Math.round`, `Number(x) * rate`.
- DB: `BIGINT` + `CHAR(3)` currency column. API: amount as **string** of minor units.
- Multiply/divide/prorate return unrounded values; call `round(value, mode)` **once**, at the level the rule set declares.
- Splits: `allocate(total, weights)` (largest remainder) or derived remainder (`b = total − a`). Never round each part independently.
- Inclusive tax: `net = round(gross × 10000 / (10000 + bp))`, `tax = gross − net`.
- Cross-currency arithmetic throws; convert explicitly with a dated, typed FX rate and post the difference.
- Issued/posted/locked money documents are immutable; corrections are new documents.
- Every money-moving write has an idempotency key with a UNIQUE constraint.
- Displays use `format(money, locale)`; display strings are never parsed back for storage.

## Procedure

1. **Model**: add/adjust types using `Money`, `Rational`, `Rate`. Validate money in DTOs with class-validator (string of minor units + ISO currency).
2. **Compute**: write the calculation as a pure function in the relevant `the module `domain/` folder` or module `domain/` folder. Keep intermediate values `Rational`.
3. **Round**: one `round()` per declared level, mode from the rule set or config — no default.
4. **Split/allocate**: use `allocate()`; add a property test asserting `Σ parts == total`.
5. **Persist**: `BIGINT` columns with CHECK bounds; header totals verified against lines (trigger or verifier).
6. **Expose**: string minor units in OpenAPI; regenerate the client.
7. **Display**: `MoneyDisplay` / `format()`; inputs via `MoneyInput` (no floats in the browser either).
8. **Test** (see `references/testing.md`): unit tests per rounding mode at ±x.5, zero, negatives, max bound, 0- and 3-decimal currencies; property tests for sums; golden fixtures for regime calculations.
9. **Review**: paste the checklist from `references/review-checklist.md` into the PR and tick every line.

## Common pitfalls → fixes

| Pitfall | Fix |
|---|---|
| `price * qty` with JS numbers | `round(mul(price, Rational.fromDecimal(qty)), mode)` |
| Loan schedule leaves a remainder | Use `apps/api/src/core/finance-math`; final row = remaining balance |
| Tax per line summed ≠ tax on total | Use the rule set's `roundingLevel`; if `document`, compute on the total then `allocate()` back |
| Two halves rounded separately differ from total by 1 | Derived remainder |
| Proration with seconds vs milliseconds | `prorate(amount, remainingMs, periodMs, mode)` only |
| Percent discount then tax on undiscounted base | Allocate discount to lines first, then compute tax |
| EMI schedule leaves 0.01 outstanding | Last instalment = remaining outstanding |
| JSON `12345.67` loses precision | Strings of minor units |
| Assuming 2 decimals | `currencyExponent(code)` |
| Editing a posted voucher | Reversal + new voucher |
| Replayed webhook charges twice | Idempotency key + inbox dedupe |

## References

- `references/patterns.md` — copy-paste patterns (line totals, tax, discounts, proration, tiers, FX, EMI, payroll proration, cash rounding).
- `references/testing.md` — test matrix and property-test templates.
- `references/review-checklist.md` — PR checklist.
