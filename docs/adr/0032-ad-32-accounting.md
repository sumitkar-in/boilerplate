# ADR 0032 — AD-32: Accounting

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Single posting path; balanced per currency; period locks; sharded/derived balances summed on read; statements from report definitions.

## Original saas-starter decision (AD-32)

Single posting path; balanced per currency; sharded balance rows summed on read; report definitions for statements — *Correctness and performance*

## Consequences for CRM / Accounting / HRMS / Payroll

Core of the Accounting module.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
