# ADR 0030 — AD-30: Large tenants

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Schema-per-tenant already allows moving a tenant schema to another database later; keep a `database_target` seam in the tenant record as a later step.

## Original saas-starter decision (AD-30)

`tenants.database_target` seam for moving a tenant to its own database later — *Scale path without redesign*

## Consequences for CRM / Accounting / HRMS / Payroll

None now.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
