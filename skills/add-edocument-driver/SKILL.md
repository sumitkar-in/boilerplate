---
name: add-edocument-driver
description: Use to add an electronic-invoice driver for clearance, network-exchange or reporting models.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-edocument-driver

## Inputs

- Model
- Schema version
- Endpoint/provider

## Steps

1. Implement EDocumentPort driver; map document → schema; validate mandatory fields before send; idempotent submit; status polling; cancellation.
2. Add fake server fixture and contract tests.

## Files touched

- `apps/api/src/core/adapters/edocument/drivers/*`

## Rules

- Credentials via SecretsPort; egress allow-list.

## Tests

- Contract suite + schema validation fixtures.

## Done when

- [ ] Selectable per legal entity.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
