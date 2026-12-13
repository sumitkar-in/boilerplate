---
name: architecture-principles
description: Use when deciding where a capability lives, how modules depend on each other, or whether to add a core service, an event or a new module.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# architecture-principles

## Inputs

- Capability or change under discussion

## Steps

1. Identify the owning module (`apps/api/src/modules/<key>`) or whether it is cross-cutting (`apps/api/src/core/`).
2. Check the dependency rule: `modules -> core -> (nothing)`; modules never import another module's internals; shared types come from `@boilerplate/contracts`.
3. Choose integration: exported service of the other module (synchronous need), domain event via outbox (async, cross-module), or event-fed table (cross-module reads).
4. Data ownership: one owner per table; others reference by id; never join across tenant schemas.
5. Prefer the simplest design that is safe; add layers (CQRS, read models) only for measured pressure and record an ADR.
6. Record boundary-changing decisions with `write-adr`.

## Files touched

- `docs/adr/*`
- `docs/FOLDER-STRUCTURE.md`

## Rules

- Jurisdiction-specific rules live in dated rule data inside the module, never in code.
- Business policy is separate from volatile infrastructure (adapters/ports).

## Tests

- Boundary lint (ESLint no-restricted-imports) passes.

## Done when

- [ ] Decision recorded where it changes a boundary.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
