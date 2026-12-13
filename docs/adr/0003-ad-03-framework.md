# ADR 0003 — AD-03: Framework

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

NestJS (API + BullMQ worker), React + Vite (web), React Native + Expo (mobile).

## Original saas-starter decision (AD-03)

NestJS for API and worker apps; React + Vite for web apps — *DI and modules map to packages; one UI stack*

## Consequences for CRM / Accounting / HRMS / Payroll

No change.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
