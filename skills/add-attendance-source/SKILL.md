---
name: add-attendance-source
description: Use when adding a punch source: web, mobile, QR, file import or device.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-attendance-source

## Before you start

Confirm ADR 0115 is accepted, and ADR 0118 for location or biometric sources.

## Rules

- Every source feeds one punch-intake service with an idempotency key; punches are append-only.
- Daily status is derived and can be recalculated until the period is locked.
- Cross-midnight shifts count on the shift start date. Time zone comes from the branch or tenant setting.
- Device and import intake runs in the worker. A new public route needs explicit sign-off.
- Never store biometric templates.

## Tests

- Duplicate punch, missing out punch, night shift, grace limit, locked period.
