# CRM module

Feature key `crm` (off by default; enable per tenant). Backend `apps/api/src/modules/crm/`, web `apps/web/src/modules/crm/`, contracts `packages/contracts/src/crm.ts`.

## Data (tenant schema, `crm_` prefix, migration `0001_init.sql`)
`crm_accounts`, `crm_contacts`, `crm_pipelines`, `crm_stages`, `crm_leads`, `crm_deals`, `crm_activities`, `crm_notes`.
Deal amount is `amount_minor bigint` + `currency char(3)`; the API returns it as a string. Deals are ordered in a stage by a base-62 fractional `rank` (`core/workflow`).

## API (`/api/v1/crm/...`, permission `crm:<resource>:<action>`)
- CRUD: `accounts`, `contacts`, `leads`, `deals`, `pipelines`, `stages`, `activities`, `notes` (list = `{rows,total,limit,offset}`).
- `POST leads/:id/convert`: one transaction creates account, optional contact and deal, marks the lead `converted`, publishes `crm.lead.converted` (ids only) to the outbox. Second call: 409.
- `GET pipelines/:id/board`: stages with deals by rank and per-currency totals.
- `POST deals/:id/move`: `{stageId, afterId?|beforeId?}`; status derives from stage flags and is checked by the deal workflow.
- `POST csv/export|import`, `GET csv/jobs/:id[/download]`: queued; processing runs only in the worker.

## Rules
- Lead status: new, contacted, qualified, lost, converted (converted only via convert). Deal status: open, won, lost.
- Roles: admin `crm:*`; member read/write plus convert, pipelines read only; viewer read. Existing tenants keep their stored roles; update them to get the new permissions.
- Accounting link: `CrmService.linkAccountingParty()` is the public entry; the accounting module will consume `crm.lead.converted`.
- PII (email, phone, names) is listed in `crm.meta.ts`; never put it in event payloads or logs.

## Tests
Unit: workflows and ranking (core). E2E (Postgres + Redis): `test/crm.e2e-spec.ts`, `test/crm-csv.e2e-spec.ts`. k6: `tests/k6/scenarios/{account,contact,lead,pipeline}.js`. Grafana: `crm.json`.

## Enable for a tenant
Set `feature_flags(tenant_id,'crm',enabled=true)`, then `pnpm migrate:module crm`.
