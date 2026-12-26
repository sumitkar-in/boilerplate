# 0141. Input tax credit reversal and reclaim

Status: proposed

## Context

Posted tax lines are append-only, yet credit taken on a purchase sometimes has to be given back and later taken again.

## Decision

- A reversal or reclaim is a new record pointing at the tax line, with its own journal (reversal: debit a chosen expense ledger, credit the input tax ledger; reclaim: the other way).
- The record and its journal (or, when journals need approval, its draft) are written in one transaction.
- Live reversals never exceed the line's tax; reclaims never exceed posted reversals. A cancelled draft or reversed journal frees its amount. Posted amounts are read from the journal itself.

## Consequences

- The ledgers and the register of adjustments tie. GSTR-3B figures do not include these adjustments yet, and no time limit or rule for when reversal is due is applied: an adviser decides.
