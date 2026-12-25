---
name: add-leave-policy
description: Use when adding or changing a leave type, accrual, carry-forward or encashment rule.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-leave-policy

## Before you start

Confirm ADR 0115 is accepted. Use `skills/code-generation` for entities.

## Rules

- Types and policies are dated tenant data. Statutory leave defaults are `verified: false` until signed off.
- Balance is the sum of an append-only ledger. Corrections are new entries.
- Accrual is a pure function in `leave/domain/`; the job passes the date and is idempotent per period.
- Encashment reaches pay as a payroll adjustment.

## Tests

- Mid-month join and exit, carry-forward cap, expiry, half day, holiday inside leave, accrual run twice.
