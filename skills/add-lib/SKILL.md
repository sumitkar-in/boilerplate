---
name: add-lib
description: Use to add a pure shared library (finance math, money, workflow rank/query): framework-free code with property tests.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-lib

## Inputs

- Name
- Where: `apps/api/src/core/<name>/` (backend) or `packages/<name>` (shared with web/mobile)

## Steps

1. Backend-only pure code -> `apps/api/src/core/<name>/`; code needed by web/mobile -> a new workspace package under `packages/` (mirror `packages/contracts`).
2. No Nest decorators, no I/O, no `Date.now()` in pure code; inject a clock where time matters.
3. Export only through `index.ts`; add `README.md` with the public API.
4. Add unit and property tests (fast-check) for calculations.
5. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/core/<name>/*` or `packages/<name>/*`

## Rules

- A shared library imports nothing from `modules/`.
- Shared types and keys go in `@boilerplate/contracts`, never redeclared.

## Tests

- Property tests for sums/allocations/ordering where applicable.

## Done when

- [ ] Public API documented; consumers import only from `index.ts`.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
