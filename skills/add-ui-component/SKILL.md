---
name: add-ui-component
description: Use to add a reusable UI component to `packages/ui-common` or a page to a web module.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-ui-component

## Inputs

- Component or page
- Target: shared (`packages/ui-common`) or module (`apps/web/src/modules/<key>`)

## Steps

1. Page layouts: pick from `skills/page-view-*`; generate with `pnpm generate:crud` or `pnpm generate:frontend-module`.
2. Look in `packages/ui-common` (incl. `AdvancedDataTable`) before building anything new.
3. Components <= 150 lines; keep page files thin (data hook, columns builder, modal components).
4. All strings through `useTranslation()`; `lucide-react` icons (no emojis).
5. Money via a money display/input component working on string minor units; never `Number()` on money.
6. Gate by tenant feature key and permission, not plan name.

## Files touched

- `packages/ui-common/*`
- `apps/web/src/modules/<key>/*`

## Rules

- Server-side search/filter/pagination only; no client-side filtering of fetched arrays.

## Tests

- Component test for loading, empty, error and populated states.

## Done when

- [ ] Keyboard accessible; no hard-coded strings.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
