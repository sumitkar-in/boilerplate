# ADR 0021 — AD-21: Identity

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Existing `core/auth` (JWT + refresh). Hardening backlog: Argon2id, refresh rotation with reuse detection, MFA/step-up for payroll approval, period lock and bank-file download.

## Original saas-starter decision (AD-21)

Argon2id; short-lived JWT + rotating refresh tokens with reuse detection; MFA; step-up; token tenant = host tenant — *Strong session security*

## Consequences for CRM / Accounting / HRMS / Payroll

[later] step-up for the most sensitive payroll/accounting actions.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
