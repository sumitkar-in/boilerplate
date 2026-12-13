---
name: add-env-var
description: Use to add an environment variable through `apps/api/src/core/config` and `.env.example`.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-env-var

## Inputs

- Name
- Purpose
- Default
- Secret?

## Steps

1. Add the key to the typed config in `apps/api/src/core/config/` with validation and a default where safe.
2. Add it to `.env.example` with a comment; never commit real values.
3. Docker: pass it through `infra/docker/docker-compose.yml` if the container needs it.
4. Read it only via the config service; never `process.env` elsewhere.

## Files touched

- `apps/api/src/core/config/*`
- `.env.example`
- `infra/docker/docker-compose.yml`

## Rules

- Secrets never in code, seeds, k6 scripts, dashboards or logs.

## Tests

- Config spec: missing required var fails fast at boot.

## Done when

- [ ] `.env.example` and compose updated.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
