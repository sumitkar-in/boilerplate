# ADR 0035 — AD-35: Assets

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Asset management is a separate future module; Accounting owns fixed-asset depreciation only if/when needed.

## Original saas-starter decision (AD-35)

Separate Assets pack; opaque check-digit tag codes; capitalisation and disposal through accounting events — *Reusable asset tracking*

## Consequences for CRM / Accounting / HRMS / Payroll

Not in the current scope.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
