# ADR 0116 — HR-04: One shared approval engine

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

Leave, regularisation, expenses, loans, exit and recruitment all need approvals. `core/workflow` only checks status transitions.

## Options considered

1. Approvals per module. 2. Shared engine in `core`.

## Decision

Option 2.
- `core/approvals`: chains as versioned tenant data (steps; approver by reporting manager, role or named user; conditions).
- A request stores the chain version it started with. Actions are append-only.
- A requester never approves their own request.
- The owning module keeps its record and reacts to the outcome through an event. `core` imports no module.

## Consequences for the affected modules

New tables and permissions in `core`. The payroll preparer and approver rule stays until payroll moves over.

## Links

[HRMS checklist](../modules/hrms-checklist.md) · [ADR 0036](0036-ad-36-shared-workflow.md)
