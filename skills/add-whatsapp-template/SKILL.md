---
name: add-whatsapp-template
description: Use to add or change WhatsApp message templates (marketing, utility, authentication) including components, variables mapped to contact/lead fields, buttons and sync with Meta.
license: Apache-2.0
compatibility: NestJS 11+, TypeScript 5.x, Node 22+, PostgreSQL 16, Drizzle ORM, pnpm workspaces
---

# add-whatsapp-template

## Inputs

- Name, language, category
- Components
- Variable mapping

## Steps

1. Create through the template editor/API (`createTemplate`); never insert approved templates by hand.
2. Map variables to contact/lead fields with sample values; preview.
3. Wait for status webhook; handle rejection reasons and category changes.
4. For phone-number requests add a `REQUEST_CONTACT_INFO` button; for forms use a Flow button.

## Files touched

- `apps/api/src/modules/marketing/application/templates/*`

## Rules

- Only approved templates are sendable; category decides the endpoint.

## Tests

- Preview and variable validation tests.

## Done when

- [ ] Template approved and selectable in campaigns and rules.

## Hand-offs

- Money involved → `handle-money`. Commit and PR → `git-commit-pr` + `write-task-pr`. Boundary question → `architecture-principles`.
