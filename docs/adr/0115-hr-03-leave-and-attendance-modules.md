# ADR 0115 — HR-03: Leave and attendance are separate modules

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

ADR 0105 and `docs/DELIVERY-PLAN.md` place holidays, leave, shifts and punches in the second People phase. `docs/PLAN.md` section 17 entitles leave and attendance separately.

## Options considered

1. Inside `people`. 2. Separate `leave` and `attendance` modules.

## Decision

Option 2. This changes the module boundary in ADR 0105.
- `leave` and `attendance`, each with its own feature key, prefix `hr_`, depending on `people` through its exported services.
- Holiday calendars belong to `leave`; `attendance` reads them through a service.
- `payroll` reads payable days and overtime through exported services, only from a locked period.

## Consequences for the affected modules

`people` stays core. Payroll manual unpaid days remain as the fallback when neither module is enabled.

## Links

[HRMS checklist](../modules/hrms-checklist.md) · [ADR 0105](0105-pe-01-people-core.md)
