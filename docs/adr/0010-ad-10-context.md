# ADR 0010 — AD-10: Context

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

`TenantContext` is resolved by the tenant resolver middleware and held in AsyncLocalStorage; services take it as the first argument. `withTenantDb()` currently does `SET search_path` / `RESET search_path` on a pooled client and opens no transaction; multi-statement writes must use `db.transaction` inside the callback.

## Original saas-starter decision (AD-10)

AsyncLocalStorage (`nestjs-cls`); per-request transaction with `SET LOCAL` session settings — *No cross-request leakage; pooler-safe*

## Consequences for CRM / Accounting / HRMS / Payroll

Jobs rebuild the context from the payload; they never reuse request context.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
