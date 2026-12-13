---
name: add-email-template
description: Use to add a branded, logic-less email/letter template.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-email-template

## Inputs

- Key
- Variables

## Steps

1. Add template with plain-text fallback; declare variables; sanitiser applies.

## Files touched

- `apps/api/src/modules/notifications/templates/*`

## Rules

- No code execution, no remote resources.

## Tests

- Injection test.

## Done when

- [ ] Preview renders for two brands.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
