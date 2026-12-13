---
name: nestjs-production
description: Use for configuration, logging, metrics, health checks, rate limiting, OpenAPI, graceful shutdown, images and deployment concerns.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# nestjs-production

## Inputs

- Service or endpoint

## Steps

1. Add env vars via `add-env-var`.
2. Log with request id and tenant id; redact secrets and PII (`apps/api/src/core/logging`).
3. Expose metrics (`core/metrics`) and add a Grafana panel (`pnpm generate:grafana-dashboard --module=<key>`).
4. Keep `ThrottlerModule` and per-route `rateLimit` on; document endpoints in Swagger.
5. Verify the Docker image runs as non-root; rehearse rollout and rollback on staging (`docs/runbook.md`).

## Files touched

- `apps/api/src/core/{config,logging,metrics}/*`
- `infra/docker/*`

## Rules

- Measure before optimising.
- Immutable images; configuration by env only.

## Tests

- Readiness fails when dependencies fail.

## Done when

- [ ] Dashboards show the new signals.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
