---
name: add-adapter
description: Use to put an external system (WhatsApp, e-invoice, bank, email, SMS, storage) behind a port with swappable drivers.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-adapter

## Inputs

- Port name
- Drivers
- Config keys

## Steps

1. Create `apps/api/src/core/adapters/<port>/` with the port interface, a DI token and a `drivers/` folder.
2. Select the driver by env (`add-env-var`); vendor SDK imports live only in driver files.
3. Normalise vendor errors to one adapter error type; add timeout, retry and circuit breaker in a wrapper.
4. Add a fake driver and one shared contract spec that every driver must pass.
5. Outbound calls through the egress-safe HTTP client (allow-list, no private/metadata IPs).
6. Write the failing test for each acceptance criterion first, then run `pnpm --filter api test -- <path>`; before commit run `pnpm lint && pnpm build && pnpm --filter api test`.

## Files touched

- `apps/api/src/core/adapters/<port>/*`

## Rules

- No `new VendorClient()` outside drivers.
- Credentials only via config/secrets; never logged.

## Tests

- Contract spec passes for the fake and each real driver (real ones behind a flag in CI).

## Done when

- [ ] Business code depends on the port only.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
