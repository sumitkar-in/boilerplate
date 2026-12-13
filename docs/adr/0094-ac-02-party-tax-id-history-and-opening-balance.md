# ADR 0094 — AC-02: Party tax identifier history and opening balance

- Status: proposed
- Alignment with boilerplate: Adapted
- Date: 2026-12-12
- Deciders: architecture owner

## Context

A party's tax identifier appears on documents already issued, so a change must not erase the old value. A business moving to these books also brings balances that predate its first voucher. Both were built (P-2, P-4) before this record was written.

## Options considered

1. **History:** rely on the audit log, or keep an append-only table. The audit log must not hold personal data (ADR 0044), so it cannot carry the old value.
2. **Opening balance:** an editable column on the party, an editable opening journal, or an ordinary dated voucher.

## Decision

- `ac_party_tax_id_history` is append-only (triggers), written in the same transaction as the change. The first row's previous value is the identifier at creation. A party with history cannot be deleted, only deactivated. The values are personal data: never logged or audited.
- An opening balance is a voucher posted through the one posting path against the `opening_balance` system ledger, stamped with the source `accounting.party-opening`.
- It is dated on or before the first voucher that is not an opening one, so any number of parties can each take one.
- One live opening voucher per party. A wrong one is corrected by reversing it (ADR 0019).
- An owed balance carries a bill, so ageing and settlement include it; an advance does not.
- Opening balances are not imported by CSV.

## Consequences for the affected modules

- A party's ledger and ageing need no special case for opening balances.
- Once trading has started, a forgotten opening balance can only be dated back to the first trading date or earlier, and period locks apply to it.
- Year-end roll-forward is a separate decision.

## Links

[ADR 0019](0019-ad-19-immutability.md), [ADR 0032](0032-ad-32-accounting.md), [ADR 0044](0044-bp-07-pii-and-secrets.md)
