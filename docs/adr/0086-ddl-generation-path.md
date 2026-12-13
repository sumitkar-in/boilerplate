# ADR 0086 — Tenant DDL generation path (spike T-002)

- Status: accepted
- Date: 2026-12-10
- Deciders: platform architecture owners

## Context

AD-05 and AD-07 require typed per-tenant tables and generated DDL from one template source, with no hand-written DDL. Spike T-002 (`spikes/ddl/`) tested two generators against PostgreSQL 16.

## Options considered

1. `drizzle-kit/api` (`generateDrizzleJson` + `generateMigration`) driven by tables built at runtime from templates.
2. Identifier-quoting generator written in-repo (no drizzle-kit), additive diffs only.

## Decision

Primary path is option 1 behind the `DdlGenerator` port. Option 2 stays as the tested fallback; both must produce an identical introspected schema (columns, defaults, indexes). Pinned versions: `drizzle-kit` 0.31.11, `drizzle-orm` 0.45.4 (exact versions, bumped only by a task with the equivalence test green). `defineTenantTable(prefix, template)` validates prefix (`t<1000+>`) and table name by regex and caches tables in an LRU keyed by prefix, name and template version.

## Consequences

- Positive: one template source feeds runtime tables, CREATE and ALTER; fallback removes single-vendor risk.
- Negative: drizzle-kit programmatic API is not a stable public contract, hence the pin and the equivalence test.
- Follow-ups: T-050/T-051 productionise the template format and snapshots; destructive ALTERs stay out of scope (AD-08 expand/contract).

## Links

- Task T-002; `spikes/ddl/test/ddl.test.ts`; AD-05, AD-07
