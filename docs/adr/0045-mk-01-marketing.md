# ADR 0045 — MK-01: Marketing

- Status: proposed (deferred)
- Alignment with boilerplate: **Deferred**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Direct WhatsApp Cloud API behind `WhatsAppPort`; tenants connect their own WABAs via Embedded Signup (platform as Tech Provider). Applies when the Marketing/WhatsApp module is built; it feeds CRM leads and contacts.

## Original saas-starter decision (MK-01)

Direct WhatsApp Cloud API behind `WhatsAppPort`; tenants connect their own WABAs via Embedded Signup (platform as Tech Provider) — *Tenant ownership, no intermediary lock-in*

## Consequences for CRM / Accounting / HRMS / Payroll

Not part of the first four modules. CRM keeps its contact model compatible (a contact can later carry a WhatsApp BSUID).

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
