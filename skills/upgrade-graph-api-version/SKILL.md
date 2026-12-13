---
name: upgrade-graph-api-version
description: Use when moving the WhatsApp integration to a newer Graph API version or reacting to WhatsApp platform changelog entries.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# upgrade-graph-api-version

## Inputs

- Target version
- Changelog entries since current version

## Steps

1. Read WhatsApp Business Platform and Marketing Messages API changelogs between versions; list breaking changes.
2. Update fake driver, fixtures and error map; run contract suite.
3. Set `WA_GRAPH_VERSION` in staging; run nightly sandbox contract job; watch error rates.
4. Roll out to production; record the change in an ADR note.

## Files touched

- `apps/api/src/core/adapters/whatsapp/*`
- `docs/modules/MARKETING.md §13`

## Rules

- Never mix versions across calls.
- Keep parsers tolerant of new and missing fields.

## Tests

- Contract suite green on the target version.

## Done when

- [ ] Production on new version with no error-rate regression.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
