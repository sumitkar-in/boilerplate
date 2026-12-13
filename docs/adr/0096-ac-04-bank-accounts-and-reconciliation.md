# ADR 0096 — AC-04: Bank accounts and reconciliation

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

Books must tie to bank statements (T-179). Plan section 8 forbids storing full bank account numbers.

## Options considered

1. **A bank flag on any ledger.** No place for bank facts, branches or statements.
2. **A bank account record that owns a ledger.**

## Decision

Option 2.

- A bank account creates its own ledger under a group held in `ac_bank_settings` (seeded from the default chart). Only the last four digits of the number are stored. Currency is the base currency.
- Allowed branches: none listed means every branch. The rule is enforced in the posting service, not only in pickers. Reversals are exempt, so a correction is never blocked. An inactive account takes no new postings.
- The opening balance is a dated journal against the opening-balance ledger, one live per account, on or before the account's first other entry.
- Statements are imported by CSV in the worker with their opening and closing balances, which must add up. Periods of one account may not overlap, and each continues from the previous closing balance.
- A match ties one statement line to one or more whole voucher lines of that account's ledger with the same signed total (money in is a debit on our ledger). Matches are append-only; undo adds reversal rows. Reversing a matched voucher is allowed: the match stays true to the statement, and the reversal shows as an uncleared entry until it too is matched or the original is unmatched.
- Reconciliation at a date: statement balance = book balance - uncleared book entries + statement lines not yet matched. The opening voucher counts as cleared by the first statement's opening balance.
- Statement import, matching and the report cover a whole account, so a user limited to some branches (ADR 0092) may use them only when the account is limited to branches they all have.

## Consequences for the affected modules

- The `B-{code}` template and `bank` group appear in the chart preset and, once, in migration `0022` for tenants that already have a chart.

## Known limit

A book entry dated before the first imported statement, other than the opening voucher, has no statement line to match and stays uncleared. Import statements from the start of the books. A later step can let the user mark what was outstanding at the first statement's start.

## Links

[ADR 0019](0019-ad-19-immutability.md), [ADR 0092](0092-iv-04-user-branch-access.md)
