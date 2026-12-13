# ADR 0027 — AD-27: Run modes

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Mode A: `pnpm docker:up`. Mode B: Node on host (`dev:api`, `dev:worker`, `dev:web`) with Postgres/Redis in Docker. Env-only differences.

## Original saas-starter decision (AD-27)

Mode A full Docker Compose; Mode B Node on host with Postgres/Redis in Docker; env-only differences — *Same code everywhere*

## Consequences for CRM / Accounting / HRMS / Payroll

No change.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
