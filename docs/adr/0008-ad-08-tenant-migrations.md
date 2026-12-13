# ADR 0008 — AD-08: Tenant migrations

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

The existing `tenant-migration-runner` applies module migrations per tenant. Additive or expand -> migrate -> contract. Add advisory locks, checksums and a backup gate as hardening.

## Original saas-starter decision (AD-08)

Per-tenant runner with advisory locks and checksums; additive or expand → migrate → contract — *Safe, resumable, idempotent*

## Consequences for CRM / Accounting / HRMS / Payroll

[later] checksums + advisory lock before running payroll/accounting migrations on large tenant counts.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
