# Data (PostgreSQL 16, schema-per-tenant, Drizzle)

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. **Schema per tenant** [now]: control plane in the `core` schema; each tenant has `tenant_<slug>` holding only the tables of modules enabled for it. Tables are plain-named (no `t{id}_` prefixes).
2. **Tenant access only via `withTenantDb()`** [now]: it sets `search_path` to the tenant schema (name validated against a safe pattern and produced only by provisioning). Never join across tenant schemas; never accept a schema/tenant id from request input.
3. **Drizzle builders only** [now]; raw SQL only in `apps/api/src/core/database/raw` with an entry in `EXCEPTIONS.md` [adopt] and a bound-param test.
4. **Migrations** [now]: per-module SQL files `migrations/NNNN_<name>.sql`; `pnpm migrate:core`, `pnpm migrate:module <key>`, `pnpm migrate:tenants`. Additive or expand -> migrate -> contract; applied files are immutable; every file idempotent (`IF NOT EXISTS`).
5. **IDs and time** [now]: UUID primary keys (`uuid().defaultRandom()`), `timestamptz` for system timestamps, `date` for business dates (invoice date, pay period, leave day). Do not mix them. (UUID v7 and epoch-ms from the saas-starter are not adopted.)
6. **Money columns** [adopt]: `bigint` minor units + `char(3)` currency; CHECK bounds; header totals verified against lines.
7. **High-volume append-only tables** (ledger lines, punches, audit, message events) [adopt]: index by time; consider monthly partitions when a table passes ~10M rows.
8. **Transactions** [adopt]: `withTenantDb()` runs `SET search_path`/`RESET` on a pooled client but does **not** open a transaction; wrap multi-statement writes (voucher + lines, payroll run, leave ledger) in `db.transaction(...)` inside the callback. Keep transactions short: no network calls inside one (use the outbox).
9. **Concurrency** [adopt]: document counters via row lock (`numbering`); runs (payroll, depreciation) via advisory locks; editable aggregates via optimistic `version`.
10. **Immutability** [adopt]: posted vouchers, issued invoices, approved payroll runs and locked periods are immutable by DB trigger in the module migration; corrections are new rows (reversal).
11. **Indexes**: every foreign key and every filter/sort of a list endpoint; partial indexes for status filters; check `EXPLAIN` for lists over 10k rows (`skills/db-schema-and-query-optimization`).
12. **Pagination** [now]: `ListQueryDto` + `listAndCount()` returns `{ rows, total, limit, offset }`; use cursor pagination for very large tables (ledger, audit) [adopt].
13. **Soft delete**: `deleted_at` + partial unique indexes `WHERE deleted_at IS NULL`; financial and payroll records are never deleted, only reversed or voided.
14. **Verifiers** [adopt]: every denormalised total/balance (trial balance, leave balance, outstanding) has a nightly recompute-and-compare job (`add-scheduled-job`).
15. **Backups** [now: runbook]: verified backup before any production migration; restore drills on staging (`docs/runbook.md`).
16. **Custom fields**: jsonb values must be sanitised against their definitions (see the employees service).
