# ADR 0026 — AD-26: Privacy

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

PII declared per column in `<key>.meta.ts`; statutory identifiers encrypted/tokenised and masked; DSR export/erase handlers per module (`skills/add-dsr-handler`); retention rules respect statutory retention floors.

## Original saas-starter decision (AD-26)

PII declared per column in manifests; consent, DSR, retention, legal holds, residency as platform features — *Compliance by design*

## Consequences for CRM / Accounting / HRMS / Payroll

HRMS/Payroll hold the most PII (PAN, Aadhaar, UAN, bank, salary). Declare them from day one.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
