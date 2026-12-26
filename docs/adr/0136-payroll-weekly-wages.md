# ADR 0136 — PY: Weekly wages are paid on account

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-26
- Deciders: Sumit (to accept)

## Context

Daily and hourly workers are often paid each week. Statutory contributions, professional tax and income tax are
worked out and filed by the month.

## Options considered

1. Make payroll runs weekly. Every statutory rule, return and correction would have to work on part months.
2. Pay the wage earned on account each week and recover it in the month's run.

## Decision

Option 2. An assignment with daily or hourly pay may be marked weekly. A finished week is prepared from attendance
and then paid: a share of the wage earned (`weeklyPayPercent`, default 80) posted to the employee advances ledger,
with a recovery for that month. A week that crosses a month is split. The separate-approver setting applies. The
month's run remains the only statutory record.

## Consequences for the affected modules

- Payroll: a draft run prepared before a weekly payment cannot be approved until prepared again. A month already
  approved takes no weekly pay. When pay cannot bear the recovery it carries to the next month; a settlement takes
  it all.
- Attendance: exposes a read of a few days of an open month. Missing punches and overtime wait for the month.
- A flat (not pro-rated) amount waits for the month. A constant written inside a formula is still paid each week; the
  month's run takes it back.
- A paid week can be reversed until an approved run has taken it back: the voucher is reversed, the recovery is
  cancelled and both are kept. A draft prepared before the reversal cannot be approved until prepared again.
- Paid weeks go into a bank file, built in the worker: one per paying ledger, each payment in one file only, so cash
  wages stay out. A paid week has a wage slip.
- Not covered: monthly salaries paid weekly, and weekly statutory filing.

## Links

- Numbered 0133, then 0135, until each was found to be taken by another ADR; migration `0023_weekly_pay.sql` still cites 0133.
- [Money](../architecture/MONEY.md)
