# ADR 0042 — BP-05: Shared contracts

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Role keys, feature keys, module config types and API envelopes come from `@boilerplate/contracts`; never redeclared locally.

## Consequences for CRM / Accounting / HRMS / Payroll

Add module keys and permissions there.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
