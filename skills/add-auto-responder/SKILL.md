---
name: add-auto-responder
description: Use to add or change auto-responder rules: triggers, conditions, actions, priority and stop semantics, with loop guard and budget limits.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-auto-responder

## Inputs

- Trigger
- Conditions
- Actions
- Priority

## Steps

1. Define the rule in data (`mk_auto_rules`); opt-out rules always evaluate first.
2. Use only registered actions; outbound HTTP through the egress-safe client.
3. Set priority and `stop`; add fixtures for matching and non-matching messages.
4. Check window and cost implications of each reply.

## Files touched

- `apps/api/src/modules/marketing/domain/rules/*`

## Rules

- Loop guard and per-tenant rate limit always active.
- Regex conditions run with a timeout.

## Tests

- Rule-order fixture tests.

## Done when

- [ ] Rule visible in editor with test console.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
