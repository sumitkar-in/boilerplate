# ADR 0006 — AD-06: Data access

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Drizzle query builders only; raw SQL only in `apps/api/src/core/database/raw` with an exceptions register (`skills/add-raw-query-exception`).

## Original saas-starter decision (AD-06)

Drizzle query builder only; raw SQL only in `libs/database/src/raw` with an exception registry — *Type safety, small injection surface*

## Consequences for CRM / Accounting / HRMS / Payroll

Ledger and payroll reports may need raw aggregates; register each one.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
