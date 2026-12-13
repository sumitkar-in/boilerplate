---
name: code-audit
description: Use for a read-only review of the repo or one module: types, lint, boundaries, tenant isolation, security, tests, money and statutory rules. Produces one evidence-backed report; never edits files.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# code-audit

## Inputs

- Scope (repo, module, path)

## Steps

1. Run read-only checks: `pnpm lint`, `pnpm build`, `pnpm --filter api test`, `pnpm audit`.
2. Sample high-risk paths: tenant access (`withTenantDb`), guards and RBAC, posting, payroll, tax, webhooks, CSV import.
3. Classify findings S1-S4 with file:line evidence.
4. Write `docs/audits/<date>-<scope>.md` as a table: severity, location, problem, fix.

## Files touched

- `docs/audits/*`

## Rules

- Read-only: do not install, fix, migrate or commit.
- Findings are not permission to implement fixes.

## Tests

- Every finding has evidence.

## Done when

- [ ] Report delivered.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
