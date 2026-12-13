# ADR 0095 — AC-03: Cost centres as line allocations

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Books need to show income and expense by department or project, across ledgers and branches, without one ledger per combination.

## Options considered

1. **A ledger per cost centre.** The chart grows with every combination.
2. **One cost centre column on the voucher line.** Cannot split a line.
3. **An allocation table beside the line.**

## Decision

Option 3.

- `ac_cost_centres` is an optional tree (code unique regardless of case). `ac_voucher_line_cost_centres` splits a posted line; it is append-only, and a commit-time trigger makes a line's splits add up to its amount whenever it has any.
- Which ledger natures may carry a cost centre is a tenant setting (default income and expense).
- Splits join the voucher's request hash only when present, so older requests still replay and a replay with a different split is refused.
- A reversal copies its original's splits. Neither the setting nor a deactivated centre blocks a correction.
- A report on a centre includes the centres beneath it. The by-cost-centre pivot shows each centre's own amounts plus an unallocated column, so it adds up to the profit and loss.
- Invoices and expenses take one cost centre per item: the posted line amount can differ from the entered amount when prices include tax. Vouchers take any split.

## Consequences for the affected modules

- A posted line that was never allocated cannot be allocated later; it is corrected by reversal, like any posted data.
- Every report that reads voucher lines by cost centre still applies the branch scope (ADR 0092).

## Links

[ADR 0019](0019-ad-19-immutability.md), [ADR 0092](0092-iv-04-user-branch-access.md)
