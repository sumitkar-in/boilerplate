# ADR 0038 — BP-01: Generator first

- Status: accepted
- Alignment with boilerplate: **Adopted**
- Date: 2026-12-11
- Deciders: architecture owner

## Context

The saas-starter plan defines this decision for a platform built from scratch. The boilerplate already has its own conventions (see `CLAUDE.md` and `docs/multi-tenant-modular-boilerplate-architecture.md`). This ADR records the version that applies to this repository.

## Decision

Never hand-write what a generator produces: `generate:module|entity|crud|frontend-module|cron-job|k6-scenario|grafana-dashboard`. Show the spec, confirm, run, do not read back.

## Consequences for CRM / Accounting / HRMS / Payroll

All four modules start from generators.

## Links

- `docs/architecture/DECISIONS.md`
- `docs/ALIGNMENT.md`
