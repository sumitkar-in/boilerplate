# ADR 0104 — LN-01: Loans, mortgages and deposits as one module

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-13
- Deciders: Sumit

## Context

The business needs term loans (taken and given), mortgages and deposits (fixed and recurring) with schedules, accrual and repayment, posted to the books.

## Options considered

1. One module per product kind. Duplicates schedule and accrual code.
2. One `loans` module, one product model with a `kind`. Chosen.

## Decision

- Module `loans`, feature key `loans`, schema `loans`, table prefix `ln_`.
- Tables: `ln_products`, `ln_accounts`, `ln_rate_revisions` (append-only), `ln_schedule_lines`, `ln_events` (append-only).
- Money is `bigint` minor units plus `char(3)`; one rounding point; the instalment is allocated exactly between principal and interest.
- Day-count basis, compounding and penalty rules are dated rule data and tenant settings, never constants.
- Schedules, accrual and prepayment re-amortisation are pure code in `domain/` with unit tests.
- Every posting goes through the Accounting service exported from its `index.ts`; Loans never imports Accounting internals. Disbursal and repayment also emit outbox events.
- Posted events are immutable; corrections are new events.
- A monthly accrual cron posts interest per tenant.

## Consequences for the affected modules

- Accounting: new ledger mappings per product, no schema change.
- Contracts: feature key, permission keys, event names.
- Web: new `loans` micro-frontend module.

## Links

- `docs/architecture/MONEY.md`, ADR 0100 (assets posting pattern).
