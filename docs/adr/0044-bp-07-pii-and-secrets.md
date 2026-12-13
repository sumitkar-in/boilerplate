# ADR 0044 — BP-07: Secrets and PII in logs

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Secrets only via `.env`/config; never log tokens or PII; jsonb custom-field values sanitised against definitions.

## Consequences for CRM / Accounting / HRMS / Payroll

Payroll and HRMS handle the most sensitive data.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
