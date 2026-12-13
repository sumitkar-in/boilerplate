# ADR 0005 — AD-05: Identifier safety

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Schema names are produced only by tenant provisioning and validated by a strict pattern before `SET search_path`; no table or schema identifier ever comes from request input.

## Original saas-starter decision (AD-05)

Physical table names only from `tenant_table_registry`; services use logical names; regex check as defence in depth — *No user-controlled identifiers*

## Consequences for CRM / Accounting / HRMS / Payroll

Keep the pattern check in `withTenantDb()`; raw SQL helpers never accept identifiers from callers.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
