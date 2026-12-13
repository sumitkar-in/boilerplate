# ADR 0023 — AD-23: Custom domains

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Tenants resolve by subdomain / `x-tenant-id` / JWT claim. Custom domains with SNI/ACME (saas-starter ADR 0087) are deferred.

## Original saas-starter decision (AD-23)

Nginx with SNI-chosen certificate paths; app-driven ACME HTTP-01 after DNS verification — *Custom-domain TLS without reloads*

## Consequences for CRM / Accounting / HRMS / Payroll

None for the four modules.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
