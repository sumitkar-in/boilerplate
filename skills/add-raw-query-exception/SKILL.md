---
name: add-raw-query-exception
description: Last resort: register a raw-SQL helper (reports, bulk aggregates) with reason, test and reviewer.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-raw-query-exception

## Inputs

- Query purpose
- Why the Drizzle builder cannot express it

## Steps

1. Confirm the Drizzle query builder (or `sql` template) cannot do it.
2. Add the function in `apps/api/src/core/database/raw/`; use the `sql` tag with bound params and identifiers only from a fixed whitelist.
3. Register it in `raw/EXCEPTIONS.md` with reason, owner and review date.
4. Run it through `withTenantDb()` so it is scoped to the tenant schema.

## Files touched

- `apps/api/src/core/database/raw/*`

## Rules

- Never string concatenation or interpolated SQL.
- Never accept a schema name from input.

## Tests

- Spec with a hostile string input proves it is bound, not interpolated.

## Done when

- [ ] Exception registered and reviewed.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
