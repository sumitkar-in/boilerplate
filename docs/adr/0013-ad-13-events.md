# ADR 0013 — AD-13: Events

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Transactional outbox -> BullMQ relay with consumer inbox dedupe; payloads carry ids only. Built in `apps/api/src/core/events` (outbox, inbox, relay); first used by CRM lead conversion into an Accounting party.

## Original saas-starter decision (AD-13)

Transactional outbox → BullMQ relay; consumer inbox dedupe; payloads carry IDs only — *No lost or duplicate effects*

## Consequences for CRM / Accounting / HRMS / Payroll

Needed for payroll -> accounting journal, CRM won deal -> invoice, employee -> payroll setup.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
