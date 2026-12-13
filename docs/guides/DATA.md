# Data

1. **ORM-first**: Drizzle builder for all CRUD; raw SQL only in `libs/database/src/raw` with registry entry and test.
2. **Tenant access only via `TenantDb`** with logical names; physical prefixes never leave the database layer.
3. **High-volume append-only tables** (history, punches, message events) are indexed by time; platform-wide ones (usage events, outbox) are partitioned by month.
4. **Migrations**: generated from templates; additive or expand → migrate → contract across releases; destructive steps need approval and longer backup retention.
5. **Every migration idempotent** and tested twice (empty DB, fixture DB).
6. **Transactions short**: no network calls inside a DB transaction (use outbox).
7. **Concurrency**: counters via row lock; runs via advisory locks; editable aggregates via optimistic `version`; hot aggregates via sharded rows.
8. **Immutability** for issued/posted/locked records enforced by triggers; corrections are new rows.
9. **Indexes** for every foreign key and every filter in a list endpoint; partial indexes for status filters; check `EXPLAIN` for list queries over 10k rows.
10. **Pagination by cursor**, never offset for large tables.
11. **Soft delete** with `deleted_at` + partial unique indexes `WHERE deleted_at IS NULL`.
12. **Time**: system timestamps epoch ms; business dates `DATE` in entity timezone; never mix.
13. **Verifiers**: every denormalised total or balance has a nightly recompute-and-compare job.
14. **Backups before migrations**, tested restores weekly, erasure ledger replay after restore.
