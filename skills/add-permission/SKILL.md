---
name: add-permission
description: Use to add an RBAC permission and wire it to routes and default roles.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-permission

## Inputs

- Module
- Resource
- Action
- Roles that get it by default

## Steps

1. Name it `<module>:<resource>:<action>` (e.g. `accounting:vouchers:post`) in `packages/contracts/src/rbac.ts`.
2. Grant it in `DEFAULT_ROLE_PERMISSIONS` (owner has `*`); use wildcards such as `<module>:*` only for admin.
3. Guard the route with `@Permissions('<module>:<resource>:<action>')`.
4. Mirror the check in the web UI to hide actions the user cannot perform (UI is convenience, API is the control).
5. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `packages/contracts/src/rbac.ts`
- controllers

## Rules

- Sensitive actions (post voucher, approve payroll, lock period) get their own permission, never `*:update`.

## Tests

- Role without the permission receives 403.

## Done when

- [ ] Permission documented in `docs/modules/<module>.md`.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
