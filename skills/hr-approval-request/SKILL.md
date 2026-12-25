---
name: hr-approval-request
description: Use when adding a request that needs approval: leave, regularisation, expense, loan, exit.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# hr-approval-request

## Before you start

Confirm ADR 0116 is accepted. If it is not, ask before building approvals inside a module.

## Rules

- Chains, approver rules and escalation times are tenant data, never literals.
- The request keeps its chain version; actions are append-only.
- No self-approval. Approval is idempotent and safe under concurrent actions.
- Apply the outcome from the event, once.

## Tests

- Self-approval refused; double approval applies once; chain edit does not change open requests.
