---
name: add-feature
description: Use to add a platform capability to `apps/api/src/core/` (numbering, audit, events/outbox, money, adapters) that several modules share.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-feature

## Inputs

- Capability name
- Consumers (modules)
- Public API

## Steps

1. Confirm it is genuinely cross-cutting (two or more modules); otherwise keep it inside the owning module.
2. Create `apps/api/src/core/<name>/` with `<name>.module.ts`, a service and a spec; export a minimal public API.
3. Core code never imports from `modules/`; modules import core.
4. Register in `app.module.ts` (and `worker.module.ts` if jobs need it); read config only through `core/config`.
5. Record the decision with `write-adr` if it changes a boundary or data ownership.
6. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/core/<name>/*`
- `docs/adr/*`

## Rules

- Core never knows which business module is running.
- No `process.env` outside `core/config`.

## Tests

- Unit spec for every public method.

## Done when

- [ ] At least two consumers or a documented reason for the shared home.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
