# ADR 0041 — BP-04: Bulk work in the worker

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

CSV import/export and other heavy jobs run in the BullMQ worker, never in the API process. Reference module: `employees`.

## Consequences for CRM / Accounting / HRMS / Payroll

Employee/lead/ledger import-export.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
