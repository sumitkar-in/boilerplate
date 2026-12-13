---
name: add-lead-pipeline
description: Use to add or change lead pipelines, workflows (statuses, transitions, validators, post-functions), custom fields, assignment and scoring rules.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-lead-pipeline

## Inputs

- Pipeline key and name
- Statuses and categories
- Transitions
- Custom fields

## Steps

1. Define workflow with `apps/api/src/core/workflow` workflow engine; categories todo/in_progress/won/lost.
2. Add validators (e.g. lost reason required) and post-functions (assign, notify, convert).
3. Configure custom fields, assignment strategy and score rules.
4. Add fixtures for every transition path.

## Files touched

- `apps/api/src/modules/crm/domain/leads/*`

## Rules

- Never import the Tasks module; use the shared workflow core in `apps/api/src/core/workflow`.
- Lead value is Money (handle-money).

## Tests

- Transition and numbering tests.

## Done when

- [ ] Board shows columns; detail page shows transitions.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
