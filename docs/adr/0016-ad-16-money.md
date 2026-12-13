# ADR 0016 — AD-16: Money

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Integer minor units, explicit rounding, exact allocation in `apps/api/src/core/money` (rules M1-M20 in `docs/architecture/MONEY.md`). Amounts cross the API as strings.

## Original saas-starter decision (AD-16)

Integer minor units, explicit rounding, exact allocation via `libs/money` (rules M1–M20) — *Correct to the minor unit*

## Consequences for CRM / Accounting / HRMS / Payroll

First thing to build before Accounting or Payroll: money lib + property tests.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
