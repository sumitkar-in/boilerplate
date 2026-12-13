# ADR 0012 — AD-12: Validation

- Status: accepted (replaces the saas-starter decision)
- Alignment with boilerplate: **Replaced**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

class-validator DTOs with the global `ValidationPipe({ whitelist: true })`. Zod is not used for DTOs; rule files and DSLs are validated by their own schema checks.

## Original saas-starter decision (AD-12)

Zod schemas shared by DTOs, OpenAPI and frontend — *One schema everywhere*

## Consequences for CRM / Accounting / HRMS / Payroll

Money DTO validators (minor-unit string + ISO currency) live in `core/money`.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
