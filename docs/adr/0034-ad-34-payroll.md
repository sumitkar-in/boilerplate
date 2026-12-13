# ADR 0034 — AD-34: Payroll

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Statutory archetypes and withholding methods parameterised by dated rules; a `rule_snapshot` stored per run; chunked runs in the worker with a completion barrier; payroll journal posted to Accounting by event.

## Original saas-starter decision (AD-34)

Statutory archetypes S1–S14 and withholding W1–W4 parameterised by rule packs; `rule_snapshot` per run; chunked runs with completion barrier — *Reproducible, multi-jurisdiction payroll*

## Consequences for CRM / Accounting / HRMS / Payroll

Payroll depends on HRMS (attendance, leave, salary structure) and Accounting (journal).

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
