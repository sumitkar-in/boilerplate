---
name: add-pii-field
description: Use when a column holds personal data.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-pii-field

## Inputs

- Table.column
- Category
- Purpose
- Lawful basis

## Steps

1. Declare in `<key>.meta.ts` (`pii`); choose storage (plain/encrypted/token/hash); add masking.

## Files touched

- <key>.meta.ts

## Rules

- Sensitive categories encrypted.

## Tests

- Conformance passes.

## Done when

- [ ] Appears in RoPA.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
