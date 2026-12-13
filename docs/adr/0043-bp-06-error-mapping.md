# ADR 0043 — BP-06: Error mapping

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Global `PostgresExceptionFilter` maps 23505 to 409; `assertFound()` for not-found; services do not catch unique violations.

## Consequences for CRM / Accounting / HRMS / Payroll

No change.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
