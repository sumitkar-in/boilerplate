---
name: add-usage-limit
description: Use to meter a resource and enforce plan limits.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-usage-limit

## Inputs

- Meter key
- Aggregation

## Steps

1. Declare meter; call `UsageService.assertWithin(meter, delta)` inside the create tx.

## Files touched

- <key>.meta.ts
- service

## Rules

- Hard limits re-checked under lock.

## Tests

- 100-way race test.

## Done when

- [ ] 402 with limit/used/upgradeUrl.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
