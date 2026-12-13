---
name: whatsapp-cloud-api
description: Use when sending WhatsApp messages or calling WhatsApp Business Platform endpoints (messages, marketing messages, media, templates, usernames, contact book, numbers) through WhatsAppPort with the pinned Graph API version.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# whatsapp-cloud-api

## Inputs

- Message type and payload
- Recipient (phone or BSUID)
- Template category (if template)

## Steps

1. Build the payload with the typed builders in `apps/api/src/modules/marketing/domain/messages`; validate with class-validator.
2. Go through the sending pipeline (policy checks → router → queue); never call the driver directly from controllers.
3. Marketing-category templates always go to `sendMarketing` (`/marketing_messages`); everything else to `sendMessage`.
4. Use `recipient` for BSUIDs, `to` for phone numbers; block phone-only authentication templates for BSUID recipients.
5. Add/extend fake-driver behaviour and contract tests for any new endpoint or field.
6. Map new error codes in `mk_error_map` (retryable / permanent / policy).

## Files touched

- `apps/api/src/core/adapters/whatsapp/*`
- `apps/api/src/modules/marketing/domain/messages/*`

## Rules

- URLs built only from `WA_GRAPH_VERSION`.
- Tokens never logged; idempotency key on every send.
- Store wamid, category, billable flag and estimated cost (handle-money).

## Tests

- Contract suite + golden payload fixtures.

## Done when

- [ ] Message visible in inbox with correct status transitions.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
