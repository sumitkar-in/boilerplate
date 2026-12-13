# ADR 0001 — AD-01: Repository

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

pnpm workspaces monorepo with `apps/{api,web,mobile,ai}` and `packages/{contracts,ui-common}`; backend business code in `apps/api/src/modules/<key>`, cross-cutting in `apps/api/src/core`. No Turborepo and no `libs/features/packs/rules` top-level folders.

## Original saas-starter decision (AD-01)

pnpm workspaces + Turborepo; folders `apps`, `libs`, `features`, `packs`, `rules`; TypeScript project references; ESM — *Strict package boundaries, cached builds*

## Consequences for CRM / Accounting / HRMS / Payroll

New modules are folders under `apps/api/src/modules`; shared types go to `@boilerplate/contracts`; extract a workspace package only when web/mobile also need the code.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
