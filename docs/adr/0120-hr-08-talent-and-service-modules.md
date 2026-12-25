# ADR 0120 — HR-08: Later HR areas are separate modules

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

Recruitment, onboarding, exit, performance, learning, expenses, helpdesk and engagement are in scope.

## Options considered

1. Grow `people`. 2. One module each.

## Decision

Option 2: `recruitment`, `onboarding`, `exit`, `performance`, `learning`, `expenses`, `helpdesk`, `engagement`, each behind its own feature key.
- They use `people`, `payroll`, `loans`, `assets` and `tasks` through exported services or events.
- A candidate becomes an employee only through `PeopleService`.
- Expenses reach pay as a payroll adjustment. Final settlement is calculated by `payroll`; `exit` supplies inputs.

## Consequences for the affected modules

No change now. Each module gets its own schema confirmation before it is built.

## Links

[HRMS checklist](../modules/hrms-checklist.md)
