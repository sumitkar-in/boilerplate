# ADR 0033 — AD-33: Financing

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Loans, mortgages and deposits use `core/finance-math` with versioned schedules. Build after the Accounting core; not needed for the first CRM/HRMS/Payroll release.

## Original saas-starter decision (AD-33)

Loans, mortgages and deposits use `libs/finance-math`; schedule changes create new versions — *Exact schedules, history kept*

## Consequences for CRM / Accounting / HRMS / Payroll

Optional phase.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
