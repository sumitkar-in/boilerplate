# ADR 0029 — AD-29: Delivery

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Every unit of work is committable and deployable alone, behind the module feature flag when user-facing.

## Original saas-starter decision (AD-29)

Every task committable and deployable alone, behind a release flag when user-facing — *Continuous, low-risk delivery*

## Consequences for CRM / Accounting / HRMS / Payroll

Build each module in phases (see `FOLDER-STRUCTURE.md` build order).

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
