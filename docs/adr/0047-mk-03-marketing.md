# ADR 0047 — MK-03: Marketing

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

All marketing templates via the Marketing Messages API (`/marketing_messages`); others via `/messages`. Applies when the Marketing/WhatsApp module is built; it feeds CRM leads and contacts.

## Original saas-starter decision (MK-03)

All marketing templates via the Marketing Messages API (`/marketing_messages`); others via `/messages` — *TTL, max price, optimisation; avoids the Cloud API marketing sunset*

## Consequences for CRM / Accounting / HRMS / Payroll

Not part of the first four modules. CRM keeps its contact model compatible (a contact can later carry a WhatsApp BSUID).

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
