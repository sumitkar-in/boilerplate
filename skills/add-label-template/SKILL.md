---
name: add-label-template
description: Use to create asset tag/label templates and printer drivers (PDF sheets, ZPL thermal, RFID encoding).
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-label-template

## Inputs

- Size
- Fields
- Symbology
- Printer kind

## Steps

1. Define layout JSON; render preview via apps/api/src/core/labels.
2. Round-trip test: generated code decodes to the tag ID.
3. For RFID, define EPC layout and write/read test with fake reader.

## Files touched

- `apps/api/src/modules/assets/templates/*`

## Rules

- No tenant ID or sequential number embedded in tag codes.

## Tests

- Decode round-trip test.

## Done when

- [ ] Template selectable per category.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
