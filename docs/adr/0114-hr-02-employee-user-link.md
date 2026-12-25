# ADR 0114 — HR-02: Employees are linked to logins explicitly

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

Employees have no user id. Users are matched to employees by email, so changing an email can redirect access to payslips and bank details.

## Options considered

1. Keep email matching. 2. `user_id` column on `employees`. 3. Link table in `people`.

## Decision

Option 3.
- `hr_user_links`: `employee_id` unique, `user_id` unique, `linked_by`, timestamps.
- An administrator links and unlinks; each change is audited. Email may suggest a link, never create it.
- Self-service resolves the employee from the signed-in user through `PeopleService`. No employee id is accepted from the request body.
- No link means no self-service access.

## Consequences for the affected modules

Self-service, leave, attendance and payslip access depend on it. Task notifications move from email matching to the link.

## Links

[HRMS checklist](../modules/hrms-checklist.md)
