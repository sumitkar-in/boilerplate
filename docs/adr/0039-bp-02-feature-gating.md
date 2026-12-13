# ADR 0039 — BP-02: Feature-key gating

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Each module has `feature.json` and a key in `@boilerplate/contracts`; routes use `@TenantModuleController` + `@Permissions`; the web module loader loads a module only for tenants that have the key.

## Consequences for CRM / Accounting / HRMS / Payroll

Add `crm`, `accounting`, `hrms`, `payroll`.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
