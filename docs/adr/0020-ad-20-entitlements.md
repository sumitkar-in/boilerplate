# ADR 0020 — AD-20: Entitlements

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Feature keys per tenant via the existing feature-flags service, plus RBAC permissions. Plans, usage meters and versioned billing are out of scope until a billing module exists.

## Original saas-starter decision (AD-20)

One resolver with fixed precedence; plan versions immutable; overrides with expiry; release flags and kill switches; `/me/entitlements` is the UI source — *No drift between UI and API*

## Consequences for CRM / Accounting / HRMS / Payroll

Each module declares its feature key and permissions in contracts.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
