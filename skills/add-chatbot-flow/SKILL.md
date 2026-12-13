---
name: add-chatbot-flow
description: Use to build or change conversation flows (nodes, questions, conditions, WhatsApp Flows forms, AI replies, hand-off) and the flow interpreter.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-chatbot-flow

## Inputs

- Flow goal
- Nodes
- Fields to capture

## Steps

1. Design the graph in the builder; validate (reachable end, no dead ends, timeouts set).
2. Use WhatsApp Flow nodes for multi-field forms; map `nfm_reply` fields.
3. Test in draft mode with the fake driver; publish creates an immutable version.
4. For new node types: add interpreter handler + unit tests + builder UI palette item.

## Files touched

- `apps/api/src/modules/marketing/domain/flows/*`

## Rules

- Sessions run on the version they started with.
- Every wait has a timeout; hand-off available from any node.

## Tests

- Interpreter tests per node type.

## Done when

- [ ] Flow published and attachable to rules.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
