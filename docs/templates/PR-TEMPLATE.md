## Task / issue

## What changed

## Acceptance criteria evidence
- [ ] AC1 — test or screenshot link

## Deploy
- Feature key: `<key>` (default off) · Migration: additive | expand | none
- Rollback: disable the feature / previous image

## Checklists
- [ ] `pnpm lint && pnpm build && pnpm --filter api test` green
- [ ] Tenant access only through `withTenantDb()`; isolation spec added for new tables
- [ ] Audit events added for sensitive actions; PII declared in `<key>.meta.ts`; no PII in logs/events
- [ ] Money checklist ticked if money touched (`skills/handle-money/references/review-checklist.md`)
- [ ] UI strings via `useTranslation()`; lists server-side (`AdvancedDataTable`)
- [ ] Docs and ADR updated
