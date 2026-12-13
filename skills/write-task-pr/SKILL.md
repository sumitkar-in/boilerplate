---
name: write-task-pr
description: Use at the end of every unit of work to make it committable and deployable: acceptance evidence, flag default, migration safety, rollback note.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# write-task-pr

## Inputs

- Task or issue

## Steps

1. Tick each acceptance criterion with a link to the test or screenshot proving it.
2. Confirm the feature flag defaults off (`feature.json` `defaultEnabled: false`) for new modules.
3. Confirm migrations are additive/expand and idempotent.
4. Write deploy and rollback notes in the PR (`.github/PULL_REQUEST_TEMPLATE.md`).
5. Run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- PR description

## Rules

- One task per PR series; small, independently deployable steps.

## Tests

- Acceptance evidence present.

## Done when

- [ ] Merged and deployed behind its flag.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
