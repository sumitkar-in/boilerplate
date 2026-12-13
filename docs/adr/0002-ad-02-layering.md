# ADR 0002 — AD-02: Layering

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

`modules -> core`; modules never import another module's internals, only its exported service (or consume its events); `core` never imports `modules`. Enforce with ESLint `no-restricted-imports` zones.

## Original saas-starter decision (AD-02)

`apps → packs/features → libs`; libs layered L0–L3; packs never import packs; only public `index.ts` imports; enforced by dependency-cruiser + ESLint — *Replaceable modules, no erosion*

## Consequences for CRM / Accounting / HRMS / Payroll

Add the lint zone before the second business module lands. CRM -> Accounting and Payroll -> Accounting go through exported services/events.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
