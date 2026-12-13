# ADR 0025 — AD-25: Operations

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Migrations run after a verified backup, rehearsed on staging (`docs/runbook.md`, `skills/run-migration-safely`). A DB-backed maintenance flag is deferred.

## Original saas-starter decision (AD-25)

Migrations require verified backups and maintenance mode; DB-backed maintenance flag with Redis fast path — *Safe changes, no data loss on restore*

## Consequences for CRM / Accounting / HRMS / Payroll

Rehearse accounting/payroll migrations on a copy.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
