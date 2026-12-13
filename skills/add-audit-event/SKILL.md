---
name: add-audit-event
description: Use to add an audit taxonomy entry and `@Audited()` usage with PII-safe metadata.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-audit-event

## Inputs

- Action key

## Steps

1. Add to `<key>.meta.ts` `auditEvents`; decorate handler; list metadata keys.

## Files touched

- <key>.meta.ts

## Rules

- No raw PII or amounts beyond IDs/hashes in metadata.

## Tests

- Allow-list test.

## Done when

- [ ] Event appears in chain verify.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
