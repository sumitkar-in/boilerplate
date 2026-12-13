# ADR 0009 — AD-09: Module enablement

- Status: accepted (replaces the saas-starter decision)
- Alignment with boilerplate: **Replaced**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

A module is enabled per tenant through its feature key (`feature.json`, `packages/contracts/src/features.ts`, feature-flags service). Enabling applies the module's migrations to that tenant's schema; disabling keeps data. `defaultEnabled: false` for new modules.

## Original saas-starter decision (AD-09)

Packs enabled lazily on first entitlement; provisioning enables only plan packs; disabling keeps data — *Controls table count and cost*

## Consequences for CRM / Accounting / HRMS / Payroll

Feature keys: `crm`, `accounting`, `hrms`, `payroll`. Declare dependencies in the module README: payroll requires `hrms` + `accounting`; crm optionally links `accounting`.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
