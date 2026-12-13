# ADR 0007 — AD-07: Tenant DDL

- Status: accepted (replaces the saas-starter decision)
- Alignment with boilerplate: **Replaced**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Per-module SQL migration files (`apps/api/src/modules/<key>/migrations/NNNN_*.sql`) generated/scaffolded by `pnpm generate:module|entity`; applied by `pnpm migrate:module <key>` and `pnpm migrate:tenants`. No `DdlGenerator`, snapshots or `defineTenantTable`.

## Original saas-starter decision (AD-07)

Generated from table templates by `DdlGenerator` (drizzle-kit API + fallback); snapshots committed — *No hand-written DDL; reproducible migrations*

## Consequences for CRM / Accounting / HRMS / Payroll

Write the immutability triggers and CHECK constraints for vouchers/payroll runs as migration SQL.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
