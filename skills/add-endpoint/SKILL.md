---
name: add-endpoint
description: Use to add an API endpoint to a module: DTO validation, guards, permissions, list envelope, OpenAPI.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-endpoint

## Inputs

- Module
- Route and verb
- Request/response shape
- Permission key

## Steps

1. Plain CRUD: `pnpm generate:crud --model=<entity> --fields=a:string,b:email`. Otherwise add the method to the existing controller.
2. Request DTO with class-validator (global `ValidationPipe({ whitelist: true })` strips unknown keys). Money is a string of minor units + currency.
3. Controller uses `@TenantModuleController('<key>')`, `@Permissions('<key>:<resource>:<action>')`, `@CurrentTenant()`; no business logic in controllers.
4. List endpoints: `ListQueryDto` + `listAndCount()` returning `{ rows, total, limit, offset }`; server-side search/filter/pagination only.
5. Not found -> `assertFound(row, 'Entity')`; do not catch Postgres 23505 (the global `PostgresExceptionFilter` maps it to 409).
6. Add Swagger decorators (`@ApiOkResponse` ...).
7. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/modules/<key>/{<key>.controller.ts,dto/*}`

## Rules

- Controllers are thin: validate, authorise, call one service method.
- Tenant id comes from the authenticated context, never from the body.

## Tests

- Controller/service spec: happy path, validation failure, wrong-tenant 404, missing permission 403.

## Done when

- [ ] Endpoint documented in Swagger and covered by tests.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
