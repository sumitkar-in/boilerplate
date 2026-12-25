---
name: add-hr-letter
description: Use when adding an HR letter or certificate generated as PDF.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-hr-letter

## Before you start

Letters are versioned templates rendered through `core/pdf`.

## Rules

- Allow only listed merge fields; never evaluate template input.
- Store the rendered file and template version with the employee document (ADR 0117). Issued letters never change.
- Salary fields need pay permission. Do not log letter contents.

## Tests

- Unknown merge field rejected; missing value reported; salary letter refused without permission.
