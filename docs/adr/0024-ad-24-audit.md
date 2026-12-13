# ADR 0024 — AD-24: Audit

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Use the existing `core/common/audit-log.service`; add audit events for every money, payroll, permission and period-lock change. Hash chaining and WORM anchors are a later hardening step.

## Original saas-starter decision (AD-24)

Append-only hash-chained audit with daily anchors to WORM storage; INSERT-only grants — *Tamper evidence*

## Consequences for CRM / Accounting / HRMS / Payroll

Define `auditEvents` in each module's `<key>.meta.ts`.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
