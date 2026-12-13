---
name: release-core-version
description: Use to cut a release: bump all workspace versions with the release script, tag, and verify.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# release-core-version

## Inputs

- Bump kind (patch|minor|major)

## Steps

1. Run `node scripts/release-version.js` with the bump kind (updates root, api, web, mobile `package.json`).
2. Run the full gate; commit with a Conventional Commit (`chore(release): vX.Y.Z`).
3. Tag `vX.Y.Z` (never delete or move tags); push; let CI build images.
4. Verify the deployed version and smoke-test one tenant.

## Files touched

- `scripts/release-version.js`
- `.github/workflows/*`

## Rules

- Never delete or move tags.

## Tests

- Gate green before tagging.

## Done when

- [ ] Release notes written.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
