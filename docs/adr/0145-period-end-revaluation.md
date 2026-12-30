# ADR 0145: Open foreign bills are revalued at a period end and taken back the next day

Status: proposed

## Context

ADR 0129 left out the revaluation of open foreign bills. At a period end money owed in another currency has to be
shown at the closing rate, with the difference in profit or loss. Until now it stood at the rate of the invoice.

## Options considered

1. Change the bill and the party's ledger. Bills and their allocations are base-currency records that never change,
   and the party's balance would no longer be the sum of its bills. Rejected.
2. Keep the difference for good and work out each later gain from the last closing rate. Every payment would then
   depend on earlier revaluations. Rejected.
3. Post the difference to a ledger of its own and take it back the next day. Chosen.

## Decision

- The user gives the closing rate of each currency with an open bill. Each bill is converted and rounded once.
- One journal posts the net difference between `fx_revaluation` (a current asset, which can stand in credit) and
  `fx_unrealised`. A second one, dated the next day, takes it back.
- What is already booked for that day is subtracted, so doing it again books only the change.
- Both go through drafts, so they need whatever approval journals need.

## Consequences

Customer and vendor balances in ageing and statements stay at the invoice rate: the difference is shown on its own
line of the balance sheet. Foreign-currency bank balances are not covered, as the books hold none.
