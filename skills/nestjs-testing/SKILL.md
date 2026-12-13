---
name: nestjs-testing
description: Use when writing unit, integration, isolation, adapter-contract, golden or property tests, or overriding providers/guards.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# nestjs-testing

## Inputs

- Code under test

## Steps

1. Pick the narrowest test type that proves the acceptance criterion (Jest in `apps/api`, `*.spec.ts` beside the code).
2. Tenant code: use two tenant schemas and assert isolation (`write-isolation-test`).
3. Ports: run the shared contract spec against every driver; use fake drivers in CI.
4. Calculations (tax, posting, payroll, schedules): golden fixtures plus property tests (fast-check).
5. Load: `skills/k6-testing`; browser flows: `skills/webapp-testing`.

## Files touched

- `**/*.spec.ts`
- `tests/k6/*`

## Rules

- No real vendor calls in CI.
- Deterministic: fixed clock, seeded random.

## Tests

- Tests fail before the fix and pass after.

## Done when

- [ ] Coverage meets the targets in `docs/best-practices/TESTING.md`.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
