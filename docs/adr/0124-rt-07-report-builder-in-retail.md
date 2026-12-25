# ADR 0124 — RT-07: Retail report builder inside the retail module

- Status: proposed
- Alignment with boilerplate: Extends
- Date: 2026-12-25
- Deciders: Sumit

## Context

The retail checklist asks for a custom report builder (9.15) and marks it as BPQL work. BPQL queries tables a
tenant defines itself (JSON rows); it holds no retail, inventory or accounting data.

## Options considered

1. Widen BPQL to read other modules' tables: it would reach into their internals and bypass their branch and
   permission rules. Rejected.
2. Copy sales into BPQL tables: a second source of truth that drifts. Rejected.
3. Build the report builder in retail over the owning modules' exported services. Chosen.

## Decision

One report engine serves the built-in and custom reports: a dataset, up to `REPORT_MAX_GROUPS` groupings,
chosen measures, a branch, a name filter and a date range. Saved definitions (without dates) live in
`retail_saved_reports` and are shared by everyone who may read reports.

## Consequences

- Branch scope and permissions apply to every custom report; no query language is exposed.
- Rows are aggregated in the API process, bounded by `REPORT_MAX_DAYS`. Very large tenants would need
  aggregation in the database or a worker export.
- Only the listed datasets, groupings and measures are available; a new one is a code change.
