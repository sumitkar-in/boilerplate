# ADR 0040 — BP-03: List endpoints

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

`ListQueryDto` + `listAndCount()` returning `{ rows, total, limit, offset }`; tables are `AdvancedDataTable` with server-side search/filter/pagination only.

## Consequences for CRM / Accounting / HRMS / Payroll

Every list in the four modules.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
