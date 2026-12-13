---
name: handle-whatsapp-webhook
description: Use when adding or changing processing of WhatsApp webhooks: messages, statuses, system identity changes, templates, account/number updates, username updates.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# handle-whatsapp-webhook

## Inputs

- Webhook field and payload sample

## Steps

1. Add a golden fixture (with and without phone number, with username, with parent BSUID where relevant).
2. Parse tolerantly: `wa_id`, `from`, `recipient_id`, `username` may be missing; ignore unknown fields.
3. Resolve contact by BSUID first (`user_id` / `from_user_id` / `recipient_user_id`).
4. Process idempotently by message/status id; status only moves forward.
5. Handle `system` messages (`user_changed_user_id`, `user_changed_number`) by linking `previous_user_id`.
6. Emit outbox events for downstream consumers.

## Files touched

- `apps/api/src/modules/marketing/jobs/inbound-processor.ts`
- `apps/api/src/modules/marketing/test/fixtures/webhooks/*`

## Rules

- Signature verified before storing; respond 200 fast; heavy work async.
- Never key contacts by phone number.

## Tests

- Duplicate delivery test; out-of-order status test.

## Done when

- [ ] Fixture passes; event emitted once.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
