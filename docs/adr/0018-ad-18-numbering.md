# ADR 0018 — AD-18: Numbering

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

One numbering service in `apps/api/src/core/numbering`: gapless counters per (document type, series, fiscal period) using row locks.

## Original saas-starter decision (AD-18)

One `NumberingSeriesService` with gapless counters per (entity, document type, series, period) — *Shared by invoices, vouchers, payslips, leads, assets*

## Consequences for CRM / Accounting / HRMS / Payroll

Vouchers, invoices, payslips, employee codes, leads/deals use it.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
