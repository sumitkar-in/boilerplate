# ADR 0028 — AD-28: Releases

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Lockstep versions via `scripts/release-version.js`; tag `vX.Y.Z`; CI in `.github/workflows`. Release manifests, provenance and environment approvals are later hardening.

## Original saas-starter decision (AD-28)

Lockstep SemVer; release manifest; manual GitHub Actions workflow with dry run, environment approval, immutable tags, provenance — *Auditable change management*

## Consequences for CRM / Accounting / HRMS / Payroll

No change.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
