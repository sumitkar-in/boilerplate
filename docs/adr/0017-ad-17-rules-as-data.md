# ADR 0017 — AD-17: Rules as data

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Tax, payroll statutory, accounting profiles and return layouts are dated data files under `apps/api/src/modules/<module>/rules/`; code implements archetypes; presets are immutable and customised by cloning.

## Original saas-starter decision (AD-17)

Tax, payroll statutory, accounting profiles, document and filing rules in dated rule packs; code implements archetypes; presets immutable, customised by cloning — *No country logic in code*

## Consequences for CRM / Accounting / HRMS / Payroll

India presets (GST, PF, ESI, PT, LWF, TDS, gratuity, bonus) ship as planning defaults pending adviser sign-off.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
