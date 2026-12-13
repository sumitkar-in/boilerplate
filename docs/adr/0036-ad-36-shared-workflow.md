# ADR 0036 — AD-36: Shared workflow

- Status: accepted (adapted)
- Alignment with boilerplate: **Adapted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Shared workflow engine, fractional rank and query language live in `apps/api/src/core/workflow` and are used by Tasks and CRM pipelines (kanban: `skills/page-view-kanban`).

## Original saas-starter decision (AD-36)

Workflow engine, fractional rank and query language live in `libs/kit`, used by Tasks and Marketing leads — *Jira-like behaviour without pack coupling*

## Consequences for CRM / Accounting / HRMS / Payroll

CRM deals/leads reuse it; CRM never imports the Tasks module.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
