# ADR 0022 — AD-22: Platform admins

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Platform super-admin exists (`seed:super-admin`). Multiple admins with 4-eyes approvals and break-glass are deferred.

## Original saas-starter decision (AD-22)

Separate platform-admin identity; ≥ 2 super admins; 4-eyes approvals; break-glass; restricted impersonation — *No lockout, no silent power*

## Consequences for CRM / Accounting / HRMS / Payroll

None for the four modules.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
