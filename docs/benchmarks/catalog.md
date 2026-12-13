# Catalog-growth benchmark (T-001)

Question: how does PostgreSQL 16 behave when every tenant owns prefixed tables (`t{id}_*`) in one shared database (AD-04)?

- Script: `bench/catalog/run.mjs` (`pnpm bench:catalog`, scenarios via `--scenarios 100x40,500x40`). It creates N tenants x T tables (6 columns, primary key, one secondary index = 2 relations per table), measures, then drops its database.
- Environment: `postgres:16-alpine` in Docker Desktop (macOS, Apple silicon), 19.5 GB VM disk, default Postgres settings except `max_locks_per_transaction=1024`. One run per scenario, so treat numbers as indicative, not as a product-grade benchmark.
- Raw results: [`catalog-results.json`](catalog-results.json).

## Results

| Tenants x tables | Relations | Provision / tenant | Provision total | `pg_dump -s` | Catalog size | Database size | Plan (cold / warm) | Add one column to one table per tenant | `VACUUM ANALYZE` all |
|---|---|---|---|---|---|---|---|---|---|
| 100 x 40 | 8,000 | 174 ms | 17 s | 1.4 s | 67 MB | 0.15 GB | 0.74 / 0.03 ms | 60 ms | 1.8 s |
| 500 x 40 | 40,000 | 209 ms | 104 s | 4.9 s | 288 MB | 0.71 GB | 1.16 / 0.03 ms | 285 ms | 11.6 s |
| 2000 x 40 | 160,000 | 225 ms | 449 s | 17.7 s | 1,116 MB | 2.81 GB | 2.18 / 0.03 ms | 2.9 s | 69.5 s |
| 100 x 160 | 32,000 | 548 ms | 55 s | 3.5 s | 236 MB | 0.57 GB | 0.88 / 0.03 ms | 70 ms | 6.9 s |
| 500 x 160 | 160,000 | 791 ms | 396 s | 13.7 s | 1,113 MB | 2.81 GB | 2.02 / 0.02 ms | 837 ms | 62.6 s |
| 2000 x 160 | 640,000 | not completed | | | | | | | |

The 2,000 x 160 scenario stopped with `No space left on device`: the extrapolated database is about 11 GB plus WAL, more than the free space in the 19.5 GB Docker VM. It was not retried; no numbers are claimed for it.

## Findings

1. **Cost follows relation count, not tenant count.** 2000 x 40 and 500 x 160 both hold 160,000 relations and show the same catalog size (1.1 GB), database size (2.8 GB) and `VACUUM ANALYZE` time (63-70 s).
2. **Everything scales about linearly** up to the measured 160,000 relations: provisioning per tenant stays flat for 40 tables (174-225 ms) and grows with table count (548-791 ms for 160 tables); schema-only `pg_dump` takes about 0.1 ms per relation.
3. **Query planning is not the bottleneck.** Warm planning stayed at about 0.02-0.03 ms; a cold backend needs 2 ms at 160,000 relations (relation-cache population).
4. **Fleet-wide migrations are the practical limit.** Adding one column to one table in every tenant took 2.9 s at 2,000 tenants, and a real step touching many tables multiplies this; the runner (T-054) must batch and lock per tenant, as designed.
5. **Backup, restore and maintenance windows grow with relation count.** `pg_dump` metadata and `VACUUM ANALYZE` approach a minute at 160,000 relations.
6. Not measured: autovacuum lag under write load, lock-table pressure during a platform-wide `pg_dump` (needs `max_locks_per_transaction` >= relations in one dump transaction for non-schema-only dumps), and behaviour above 160,000 relations.

## Recommendation (ADR 0088)

- Maximum **500 fully enabled tenants (160 tables each) per cluster**, equivalently a budget of **160,000 relations per database**, which is the largest size actually measured.
- Alert at 75% of the budget (120,000 relations). New tenants beyond the ceiling go to another cluster through the `tenants.database_target` seam (AD-30).
- Because packs are enabled lazily (AD-09), most tenants hold far fewer than 160 tables; the relation budget, not the tenant count, is the enforced limit.
- Raising the ceiling requires a re-measurement on production-like hardware, including 2000 x 160 with enough disk.
