# ADR 0088 — Catalog ceiling per cluster (spike T-001)

- Status: accepted
- Date: 2026-12-10
- Deciders: platform architecture owners

## Context

AD-04 puts every tenant's tables, prefixed `t{id}_`, into one shared PostgreSQL database. The benchmark in [docs/benchmarks/catalog.md](../benchmarks/catalog.md) measured provisioning, dump, planning, fleet migration and vacuum cost up to 160,000 relations. The largest planned scenario (640,000 relations) did not complete because the test VM ran out of disk.

## Options considered

1. Set the ceiling at the largest measured size (160,000 relations, 500 fully enabled tenants).
2. Extrapolate to 640,000 relations (rejected: unmeasured).
3. No ceiling until production shows pain (rejected: moving tenants later is expensive).

## Decision

Option 1. Per cluster: at most 500 fully enabled tenants (160 tables each), expressed as a budget of 160,000 relations per database, with a warning at 75%. The values live in `ops/limits.json` and are loaded by `libs/config` (T-013); provisioning (T-055) refuses to enable more once the budget is reached and routes new tenants through `tenants.database_target` (AD-30). Raising the ceiling needs a new benchmark on production-like hardware and a new ADR.

## Consequences

- Positive: a measured, enforceable limit; no surprise at catalog sizes nobody tested.
- Negative: the limit is conservative and based on one run per scenario on a laptop-class Docker VM.
- Follow-ups: re-run `pnpm bench:catalog --scenarios 2000x160` on a host with at least 40 GB free disk; measure autovacuum lag under write load.

## Links

- Task T-001; AD-04, AD-30; `ops/limits.json`; `bench/catalog/`
