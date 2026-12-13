---
name: nestjs-engineering
description: Use when implementing any NestJS feature, fix or refactor in this monorepo: inspect first, make the smallest coherent change in the owning module, verify with sized checks.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# nestjs-engineering

## Inputs

- Task or issue

## Steps

1. Read the task, relevant ADRs and `docs/modules/<module>.md`; follow `CLAUDE.md`.
2. Check installed versions before using an API (`pnpm why @nestjs/core drizzle-orm`); prefer repo conventions over memory.
3. Locate the owning module (`apps/api/src/modules/<key>`); never put domain code in `main.ts` or `app.module.ts` beyond registration.
4. Pure rules in `domain/`; I/O in services via `withTenantDb()`; HTTP in controllers; async in `jobs/`.
5. DTOs with class-validator, `@Permissions()`, `@TenantModuleController()`; audit sensitive writes.
6. Scaffolding goes through generators (`skills/code-generation`).
7. Verify narrow first (`pnpm --filter api test -- <path>`), then the gate `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- the owning module only

## Rules

- Modules are real boundaries.
- No raw SQL outside `core/database/raw`.
- Keep PRs small (<= ~400 lines of non-generated diff).

## Tests

- Tests fail before the fix and pass after.

## Done when

- [ ] Gate green; no unrelated files touched.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
