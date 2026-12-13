---
name: add-feature-flag
description: Use to gate a module or capability per tenant: feature key, `feature.json`, `@RequireFeature`, web `module.config.ts`.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-feature-flag

## Inputs

- Feature key
- Label
- Default enabled?

## Steps

1. Module features: generated `feature.json` `{ key, label, defaultEnabled }`; add the key to `packages/contracts/src/features.ts`.
2. Backend routes: `@TenantModuleController('<key>')` already wires `FeatureFlagGuard`; sub-features use `@RequireFeature('<key>')`.
3. Frontend: module is lazy-loaded by `core/module-loader.ts` only when the tenant has the key; hide menu entries otherwise.
4. Enable for a tenant with `scripts/database/enable_feature.js` / the admin tenants API; see `skills/feature-flags`.
5. Unfinished or risky capabilities ship with `defaultEnabled: false`.

## Files touched

- `apps/api/src/modules/<key>/feature.json`
- `packages/contracts/src/features.ts`

## Rules

- No hard-coded plan names in UI or API; the tenant's feature keys are the only gate.

## Tests

- Disabled tenant gets 403/404 from the module's routes.

## Done when

- [ ] Flag defaults off in production until the module is accepted.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
