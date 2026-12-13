# ADR 0015 — AD-15: Adapters

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

External systems (e-invoice, bank files, WhatsApp, email/SMS, storage) sit behind ports in `apps/api/src/core/adapters/<port>` with env-selected drivers and a fake driver for tests.

## Original saas-starter decision (AD-15)

Every external system behind a port with drivers selected by env; shared contract tests; wrappers for retry/timeout/circuit breaker — *Vendor swaps without business-code change*

## Consequences for CRM / Accounting / HRMS / Payroll

Introduce per port when first needed; `core/storage` already follows this idea.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
