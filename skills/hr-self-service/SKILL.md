---
name: hr-self-service
description: Use when an employee or manager reads or changes their own or their team data.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# hr-self-service

## Before you start

Confirm ADR 0114 is accepted.

## Rules

- Resolve the employee from the signed-in user through `PeopleService`; never from email or a body field.
- A manager sees direct and indirect reports only. Check on the server, on lists and single records.
- Pay, bank and identifier data need their own permission, even for managers.
- Changes to bank and identity fields go through approval.

## Tests

- Another employee id is refused; unlinked user is refused; manager outside the reporting line is refused.
