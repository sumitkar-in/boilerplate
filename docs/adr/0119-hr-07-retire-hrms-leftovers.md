# ADR 0119 — HR-07: `people` replaces the `hrms` leftovers

- Status: proposed
- Alignment with boilerplate: Adopted
- Date: 2026-12-24
- Deciders: Sumit

## Context

ADR 0105 exists twice (HR-01 `hrms`, PE-01 `people`). `people` was built. The web `hrms` folder calls an API that does not exist, and `packages/contracts/src/hrms.ts` remains.

## Options considered

1. Keep both. 2. Remove the leftovers. 3. Rename `people` to `hrms`.

## Decision

Option 2.
- After confirming nothing imports them, delete `apps/web/src/modules/hrms` and the `hrms` contracts file.
- Mark ADR 0105 HR-01 superseded by PE-01. `HRMS` remains a product name only.

## Consequences for the affected modules

One People surface. No data change.

## Links

[HRMS checklist](../modules/hrms-checklist.md) · [PE-01](0105-pe-01-people-core.md)
