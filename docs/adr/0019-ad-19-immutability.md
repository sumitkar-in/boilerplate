# ADR 0019 — AD-19: Immutability

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Posted vouchers, issued invoices, approved payroll runs and locked periods are immutable (DB trigger in module migrations); corrections are new documents (reversal).

## Original saas-starter decision (AD-19)

Issued/posted/locked records immutable by trigger; corrections are new documents — *Audit and money integrity*

## Consequences for CRM / Accounting / HRMS / Payroll

Mandatory for Accounting and Payroll.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
