# ADR 0011 — AD-11: IDs and time

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

UUID primary keys (`defaultRandom()`), `timestamptz` for system timestamps, `date` for business dates, money as `bigint` minor units + `char(3)` currency. UUID v7 and epoch-ms timestamps from the saas-starter are not adopted.

## Original saas-starter decision (AD-11)

UUID v7 keys; tenant IDs BIGINT from 1000; system timestamps epoch ms; business dates `DATE` in entity timezone — *Index locality, unambiguous dates*

## Consequences for CRM / Accounting / HRMS / Payroll

Voucher dates, pay periods and leave days are `date`; created/updated are `timestamptz`.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
