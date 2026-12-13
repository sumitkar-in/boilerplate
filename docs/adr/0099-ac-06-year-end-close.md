# ADR 0099: Year-end close

Status: proposed

## Context

Income and expense ledgers keep adding up across years. The balance sheet shows all income minus expense to date as profit, so equity never settles and a closed year cannot be locked with its result carried forward.

## Decision

- The fiscal year is a tenant setting (`ac_settings.fiscal_year_start_month`, default 1). It cannot change while a year is pending or closed.
- A close is requested for a year end by one person and approved by another (`accounting:periods:update` and `accounting:periods:approve`). The requester can cancel it while pending.
- Approving posts, through the posting service, one closing journal per branch dated the year end: each income and expense ledger is zeroed and the sum goes to the retained earnings ledger. The journals are flagged `is_closing`. Then the books are locked through the year end, logged like any lock change.
- Profit and loss, and its by-branch and by-cost-centre forms, leave closing journals out, so a closed year still shows its income and expense. The balance sheet and trial balance keep them, so profit to date restarts at nil and equity holds the result.
- Years close in order, one live close per year. Only the latest closed year reopens, with a reason: the lock moves back to the day before the year, each closing journal is reversed (flagged closing) dated the year end, and the close is marked reopened. Nothing is deleted.
- Balance sheet ledgers carry forward on their own; the opening balance of the new year is the closing balance of the old one.

## Consequences

- Entries without a branch close into the sole active branch when there is one, since the posting service assigns it.
- The audit-trail export (CSV in the worker) and a close screen are still to do.
