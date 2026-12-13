# ADR 0004 — AD-04: Tenancy

- Status: accepted (replaces the saas-starter decision)
- Alignment with boilerplate: **Replaced**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Shared PostgreSQL 16 database, **one schema per tenant** (`tenant_<slug>`), control plane in `core`. Tables are plain-named; `withTenantDb()` sets `search_path`. The saas-starter's `t{tenantId}_` prefixed tables, `TenantTableRegistry` and per-prefix DDL generation are not used.

## Original saas-starter decision (AD-04)

Shared PostgreSQL 16 database; tenant business tables prefixed `t{tenantId}_`; control plane in `public`; no per-tenant pools — *Simple operations at small/medium scale*

## Consequences for CRM / Accounting / HRMS / Payroll

All CRM/Accounting/HRMS/Payroll tables are ordinary Drizzle entities in the module's `entities/`; a tenant only gets them when the module is enabled. Catalog growth is bounded per tenant schema instead of one huge catalog.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
