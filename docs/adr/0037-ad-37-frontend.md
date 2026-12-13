# ADR 0037 — AD-37: Frontend

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

One UI kit in `packages/ui-common` (incl. `AdvancedDataTable`), i18next, lucide icons, page layouts from `skills/page-view-*`. WCAG 2.2 AA and RTL are targets.

## Original saas-starter decision (AD-37)

One design system (`libs/ui`), tokens + tenant theming, WCAG 2.2 AA, i18n/RTL, money components — *Consistent, accessible UI*

## Consequences for CRM / Accounting / HRMS / Payroll

Money display/input components added to ui-common.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
