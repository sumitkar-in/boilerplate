# Multi-Tenant SaaS Starter — Implementation Plan

NestJS · PostgreSQL 16 · Drizzle · Redis/BullMQ · React · Nginx

One codebase, built once as a reusable **platform core**, used to ship many products by adding **packs** (business modules) and **rule packs** (tax, payroll and accounting rules as data). The first products are Tasks, Accounting (with loans, mortgages and deposits), HRMS with Payroll, Asset Management, and Marketing with WhatsApp and lead management.

### Documentation map

| Document | Purpose |
|---|---|
| `docs/PLAN.md` (this file) | The complete plan; every other document goes deeper on one part of it |
| [`docs/architecture/DECISIONS.md`](architecture/DECISIONS.md) | All architectural decisions in one list |
| [`docs/architecture/MONEY.md`](architecture/MONEY.md) | Money handling contract (rules M1–M20, API, review checklist) |
| [`docs/modules/TAX.md`](modules/TAX.md) | Tax archetypes, presets (GST default), custom tax builder, e-documents |
| [`docs/modules/ACCOUNTING.md`](modules/ACCOUNTING.md) | Accounting types, chart-of-accounts models, statement formats, audit trail |
| [`docs/modules/PAYROLL.md`](modules/PAYROLL.md) | Statutory archetypes, withholding methods, payroll presets, mediclaim |
| [`docs/modules/ASSETS.md`](modules/ASSETS.md) | Asset management and tagging |
| [`docs/modules/MARKETING.md`](modules/MARKETING.md) | WhatsApp Cloud API, MM API, usernames/BSUIDs, campaigns, auto-respond, Jira-like leads |
| [`docs/components/UI-COMPONENTS.md`](components/UI-COMPONENTS.md) · [`LIB-COMPONENTS.md`](components/LIB-COMPONENTS.md) | Component catalogues |
| [`docs/guides/`](guides/README.md) | Engineering, data, money, security, testing, frontend and delivery practices |
| `skills/` | Agent skills (see `skills/README.md`) |
| `tasks/` | One document per deployable task, in dependency order (`tasks/INDEX.md`) |
| `templates/` | Task, ADR and PR templates, rule-pack manifest, CODEOWNERS, release workflow |

---

## Contents

1. Overview · 2. Principles · 3. Technology choices · 4. Repository layout and boundaries · 5. Module contracts · 6. Data conventions · 7. Money handling · 8. Tenancy and data engine · 9. Identity, access and members · 10. Domains and branding · 11. Plans, entitlements and billing · 12. Events, jobs and adapters · 13. Files, notifications and audit · 14. Operations: maintenance, backups, migrations · 15. Tax engine · 16. Accounting · 17. HRMS and payroll · 18. Tasks · 19. Asset management · 20. Marketing and leads · 21. Frontend and UI components · 22. Library components · 23. Security and privacy · 24. Testing · 25. Deployment and observability · 26. Release and versioning · 27. Delivery plan · 28. Definition of done · 29. Risks

---

## 1. Overview

| Item | Choice |
|---|---|
| Tenancy | Shared PostgreSQL database; each tenant's business tables are prefixed `t{tenantId}_`; control-plane tables in `public` |
| Products | Packs: `tasks`, `accounting`, `hrms`, `assets`, `marketing` (plus reference `crm`, `commerce`) |
| Jurisdictions | No country logic in code. Taxes, payroll deductions, accounting layouts and document rules are data in dated **rule packs** |
| Commercials | Plans with immutable versions, feature entitlements, usage limits, subscriptions, invoices |
| Delivery | Small tasks, each committed and deployed on its own behind a release flag |

Goals: correct money to the last minor unit; strict tenant isolation; every module replaceable; new product = new packs + configuration.

## 2. Principles

1. **Core once, products many.** `libs/` and `features/` never know which product is running.
2. **Rules are data.** Code implements tax and payroll *archetypes*; rates, slabs, thresholds and return layouts live in dated rule packs. Ready-made presets ship with the product.
3. **Boundaries are packages.** Each lib, feature and pack is a workspace package with a public `index.ts`. No deep imports, no cycles.
4. **Pure domain, ports at the edges.** Calculations (tax, posting, payroll) are pure functions; external systems sit behind ports with swappable drivers.
5. **Reliable by construction.** Transactional outbox for events, idempotency keys for writes, append-only ledgers, immutable issued documents.
6. **Small, shippable steps.** Additive migrations, release flags, one task per PR series.
7. **Simplest safe design.** Cohesive modules first; add layers or services only when a measured need appears.

## 3. Technology choices

| Area | Choice | Reason |
|---|---|---|
| Repo | pnpm workspaces + Turborepo, TypeScript project references, ESM | Strict package boundaries, cached builds |
| API / worker | NestJS (HTTP app + standalone worker app) | Modules and DI fit package boundaries |
| Database | PostgreSQL 16, one shared `pg.Pool` per process | Simple operations, transactional DDL |
| Data access | Drizzle query builder only; raw SQL only in `libs/database/src/raw` | Type safety, small injection surface |
| Tenant tables | `t{id}_{name}`, physical names resolved from a registry; DDL generated from templates | No user-controlled identifiers, no hand-written DDL |
| IDs | UUID v7 generated in app; tenant IDs `BIGINT` from 1000 | Index locality, short prefixes |
| Time | System timestamps `BIGINT` epoch ms; business dates `DATE` in entity timezone | Unambiguous |
| Context | `AsyncLocalStorage` via `nestjs-cls` | No cross-request leakage |
| Validation | Zod shared by DTOs, OpenAPI and frontend | One schema |
| Queue / cache | Redis 7 + BullMQ | Proven, simple |
| Events | Transactional outbox → BullMQ; consumer inbox dedupe | No lost or duplicate effects |
| Frontend | React + Vite + TypeScript, TanStack Query, design-system package | One UI stack |
| Proxy / TLS | Nginx with SNI-based certificate paths; app-driven ACME HTTP-01 | Custom domains without reloads |
| Run modes | Mode A: everything in Docker Compose. Mode B: Node on host, only Postgres + Redis in Docker | Same code, env differs |

## 4. Repository layout and boundaries

```text
saas-starter/
├── apps/                 composition roots only
│   ├── api/              NestJS HTTP
│   ├── worker/           NestJS processors and schedules
│   ├── cli/              `pnpm saas …` (create-pack, generate, migrate, provision, admin:bootstrap, upgrade)
│   ├── web/              tenant app and, on the admin host, the platform console (React)
├── libs/                 common libraries (no knowledge of features/packs)
├── features/             platform capabilities (tenancy, identity, access, members, entitlements, billing,
│                         numbering, audit, files, notifications, compliance, maintenance, backup, admin, health)
├── packs/                business modules (tasks, accounting, hrms, assets, marketing, crm, commerce, _template)
├── rules/                rule packs — data only (presets/*, plus tenant-selected packs)
├── skills/               agent skills (SKILL.md)
├── drizzle/              control-plane migrations
├── docker/ nginx/ systemd/  test/  docs/
```

**Dependency rules (CI-enforced with dependency-cruiser + ESLint):**

| From | May import | Must not import |
|---|---|---|
| `apps/*` | anything | — |
| `packs/*` | `libs/*`, public API of features | other packs, feature internals |
| `features/*` | `libs/*`, public API of features in its `dependsOn` | packs, internals |
| `libs/*` | lower layers only | features, packs, apps |

Library layers: **L0** `common` → **L1** `config`, `logging`, `security`, `money`, `time` → **L2** `database`, `redis`, `queue`, `http`, `observability`, `events`, `adapters` → **L3** `pack-sdk`, `kit`, `rules-runtime`, `tax-engine`, `ledger-core`, `payroll-core`, `labels`, `testing`, `api-client`, `ui`.

Additional CI rules: `pg` only in `libs/database`; vendor SDKs only in adapter drivers; tenant-prefix literals only in `libs/database` and `features/tenancy`; `lint:sql` blocks SQL statement strings outside `raw/`; `lint:money` blocks `number`-typed amounts and float math on money; `lint:jurisdiction` blocks hard-coded jurisdiction identifiers outside `rules/`.

**Feature anatomy** (same for packs):
```text
src/index.ts (public API) · manifest.ts · *.module.ts
src/api/ (controllers, DTOs) · application/ (use cases) · domain/ (pure rules)
src/infra/ (repositories, adapters) · jobs/ (processors, schedules) · schema/ (tables)
test/
```

## 5. Module contracts

```ts
export interface AppPackManifest {
  key: string; version: number;                  // version bumps when tables change
  dependsOnFeatures: string[];
  tables: TenantTableTemplate[]; migrations: TenantMigrationStep[];
  permissions: PermissionDef[]; defaultRoles: RoleTemplate[];
  features: FeatureDef[];                        // entitlement keys, value type, requires/conflicts
  events: { emits: EventDef[]; listens: EventSubscription[] };
  schedules?: ScheduleDef[];
  numberingSeries?: SeriesDef[];
  ruleKinds?: RuleKindDef[];                     // rule-pack kinds the pack consumes
  pii: PiiFieldDef[]; retention: RetentionRule[]; dsr: DsrHandlers;
  adapters?: AdapterRequirement[];
  enable?: (ctx: TenantContext) => Promise<void>;   // seed on first enable
}

export interface FeatureManifest {
  key: string; dependsOn: string[];
  module: Type; http?: Type; worker?: Type; schema?: unknown;
  permissions?: PermissionDef[]; auditEvents?: AuditEventDef[]; settings?: SettingDef[];
  health?: HealthIndicatorDef[]; pii?: PiiFieldDef[]; retention?: RetentionRule[];
}

export interface RulePackManifest {
  code: string;            // opaque code chosen by the operator, e.g. 'J-001'
  name: string;            // display label
  version: string;         // semver of the data
  ruleSets: RuleSetFile[]; // kind, effectiveFrom, effectiveTo, params (validated by engine schemas)
  fixtures: GoldenFixture[];
  requiresEngine: Record<string, string>;
  adviserSignOff?: { by: string; ref: string; date: string };
}
```

Composition: `PlatformModule.forRoot({ features: [...], packs: [tasksPack, accountingPack, hrmsPack, assetsPack, marketingPack] })`. Boot topologically sorts features, rejects cycles and duplicate keys, syncs permissions and the feature catalogue, and registers HTTP parts in `api` and worker parts in `worker`.

Packs never call each other. They communicate through outbox events; a consumer is a no-op when its pack is disabled for the tenant. Cross-pack reads use small event-fed read models.

## 6. Data conventions

| Kind | Rule |
|---|---|
| Primary keys | UUID v7 |
| Audit columns | `created_at`, `updated_at` (epoch ms), `created_by`, `updated_by`, `deleted_at` |
| Money | `BIGINT` minor units + `currency CHAR(3)`; never float (see §7) |
| Rates | basis points `INT` (1% = 100 bp); FX rates `NUMERIC(18,8)` |
| Quantities | `NUMERIC(18,4)` |
| Business dates | `DATE` in the legal entity's timezone (location → entity → tenant) |
| Identifiers | physical names ≤ 63 bytes; logical tenant table names ≤ 32 chars |
| Statutory figures | store the rule-set version used |
| Corrections | issued/posted/locked rows are immutable (DB trigger); corrections are new documents |
| Soft delete | `deleted_at` with partial unique indexes `WHERE deleted_at IS NULL` |
| Totals | header totals verified against lines (trigger or nightly verifier) |
| Numbering | one `NumberingSeriesService`: gapless counters per (entity, document type, series, period) |

## 7. Money handling

All amounts go through `libs/money`. The `handle-money` skill is mandatory for any change touching money.

**Rules**

| # | Rule |
|---|---|
| M1 | Amounts are integers in minor units (`bigint` / `BIGINT`). Never `number`, float, `REAL`, `DOUBLE`, `MONEY`. |
| M2 | Every amount carries its currency; cross-currency arithmetic throws. |
| M3 | Currency exponent (0, 2, 3) comes from the ISO 4217 table; never assume 2. |
| M4 | Multiply, divide, prorate and convert return unrounded values (`Rational`). |
| M5 | `round()` always names its mode: `HALF_UP`, `HALF_EVEN`, `HALF_DOWN`, `UP`, `DOWN`, `CEILING`, `FLOOR`, optional increment. |
| M6 | Round once, at the level the rule declares (`line`, `component`, `document`). Never round partial sums twice. |
| M7 | Splits use `allocate(total, weights)` (largest remainder); parts always sum exactly. |
| M8 | Two-part splits: `a = round(total/2)`, `b = total − a`. |
| M9 | Rates parsed exactly (`Rate.fromBp`, `Rate.fromString`); never `parseFloat`. |
| M10 | Values beyond ±9×10¹⁸ minor units throw before persistence; DB CHECK repeats the bound. |
| M11 | APIs send amounts as strings of minor units plus currency. |
| M12 | Parsing is locale-aware (decimal comma/point, 3-3 or 2-3 grouping) and rejects extra fraction digits unless a mode is given. |
| M13 | Display uses `Intl.NumberFormat`; display strings are never parsed back for storage. |
| M14 | Ledger lines store non-negative debit or credit; refunds and credit notes are separate documents. |
| M15 | FX: stored rate with type, date and source; realised and unrealised differences post to dedicated ledgers. |
| M16 | Every money-moving write has an idempotency key with a UNIQUE constraint. |
| M17 | Issued invoices, posted vouchers, locked payroll runs and payslips are immutable. |
| M18 | Every money store has a nightly verifier (TB = 0, invoice = Σ lines, payslip net = earnings − deductions, gateway = local). |
| M19 | UI shows `8.25%`; engine uses `825 bp`. |
| M20 | Tests: every rounding mode at ±x.5, zero, negatives, bounds, 0/3-decimal currencies; property tests for sums; golden fixtures per rule pack. `libs/money` has 100% coverage. |

**API**

```ts
money(minor, currency) · add · sub · neg · abs · sum · compare
mul(m, Rational|Rate|bigint) → unrounded · div(m, bigint|Rational) → unrounded
round(x, mode, increment?) → Money
allocate(total, weights[]) → Money[] · splitEven(total, n) · prorate(amount, num, den, mode)
convert(m, fxRate, mode) · parse(text, locale, currency, mode?) · format(m, locale)
```

**Standard calculations**

```text
line          = round(qty × unit_price)                              qty as exact Rational
discounts     = allocate(document_discount, line nets) before tax
exclusive tax = round(net × rate) at the declared level
inclusive tax = net = round(gross × 10000 / (10000 + rate_bp)); tax = gross − net
proration     = prorate(amount, remaining_ms, period_ms, mode); credit and charge computed separately, then netted
tiers         = accumulate exactly per tier, round once
instalments   = round each; the last instalment equals the remaining balance
cash rounding = round(total, mode, increment); difference posted to a Round-off ledger line
```

## 8. Tenancy and data engine

**Control-plane tables (`public`)**: `tenants`, `tenant_domains`, `tenant_branding`, `tenant_settings`, `tenant_table_registry`, `tenant_packs`, `tenant_migrations`, `tenant_provisioning`, `users`, `tenant_memberships`, `membership_roles`, `roles`, `permissions`, `role_permissions`, `user_sessions`, `refresh_tokens`, `login_attempts`, `platform_admins`, `approval_requests`, plans/billing tables (§11), operations tables (§14), compliance tables (§23), `outbox`, `inbox`, `numbering_series`.

**Components**

| Component | Behaviour |
|---|---|
| `TenantTableRegistry` | `resolve(tenantId, logicalName)` → physical name from `tenant_table_registry`; unknown names throw. Physical names match `^t[0-9]{4,12}_[a-z_]+$`. |
| Table templates | `defineTenantTemplate('issues', cols, {indexes, foreignKeys})`; produce typed Drizzle tables (LRU-cached per tenant) **and** generated DDL via `DdlGenerator` (drizzle-kit API with an identifier-safe fallback). Snapshots committed per pack. |
| `TenantDatabaseService.run(ctx, fn)` | Opens a transaction, sets `statement_timeout`, `lock_timeout`, `application_name='tenant:{id}'`, `app.tenant_id`; gives `fn` a `TenantDb` that accepts logical names and exposes only the query builder. Per-tenant concurrency limit. |
| Tenant context | `{ tenantId, planKey, status, requestId }` in ALS; controllers use `@Tenant()`; services never see prefixes. |
| Migration runner | Steps `schema` (generated), `data` (batched Drizzle), `raw-exception` (registry only); tracked in `tenant_migrations` with checksum; per-tenant advisory lock; `--dry-run`, `--retry-failed`; steps idempotent. |
| Provisioning | State machine `pending → provisioning → active | failed`; steps: tenant row, owner membership, enable packs in the plan, seed roles/settings/branding, subdomain, grants (audit table INSERT/SELECT only). Resumable job `provision:{tenantId}`. Active only when all steps succeed. |
| Enable pack | First entitlement of a pack runs `enable-pack`: lock → migrations → seed → `enabled`. Disabling keeps tables and data; re-enabling is instant. |
| Lifecycle | suspend (reversible) → schedule deletion (grace period) → purge (export, drop tables, remove registry rows and storage prefix, audit). Purge needs super admin, step-up and typed confirmation. |
| DB roles | `app_migrator` (DDL), `app_runtime` (DML, no DDL, no audit UPDATE/DELETE), `app_readonly`, `app_backup`, `app_audit_admin`. |
| Large tenants | `tenants.database_target` (default `shared`) lets a big tenant move to its own database later behind the same `TenantDb`. |

Catalog size: about 160 tables per fully enabled tenant. Benchmark in the first week (100/500/2,000 tenants) and set a per-cluster tenant ceiling from the numbers; shard by cluster beyond it.

## 9. Identity, access and members

**Authentication**: Argon2id passwords; login bound to the tenant resolved from the host; access JWT ≤ 15 min (`sub`, `tid`, `mid`, `sid`, `kid`) plus opaque refresh token (hashed, rotated, reuse revokes the family); logout; sessions list/revoke; idle and absolute timeouts; reset and verify-email with single-use hashed tokens; lockout with backoff per (email, IP); TOTP MFA with recovery codes; step-up (`@RequireStepUp`) for sensitive actions; optional OAuth via adapter.

**Guard chain** (one composite guard on every tenant route):
`TenantResolved → Authenticated → TenantActive → MembershipActive → TokenTenant = HostTenant → Permission → Feature`.

**RBAC**: permissions declared in manifests and synced on boot; system roles (Owner, Admin, Manager, Employee) plus tenant custom roles; permission sets cached per membership and invalidated on change.

**Members**: invite (single and CSV), accept (new or existing user), roles (multi-role), deactivate, remove with ownership hand-over, member groups (departments/teams), per-tenant security policy (require MFA, password rules, session limits, allowed email domains, IP allow-list), seat limits. Seats count `active` + `invited` memberships; over limit returns `402 PLAN_LIMIT_SEATS`.

**Owners**: 1 to `maxOwners` per tenant; at least one active owner enforced by service check and deferred constraint trigger; ownership transfer is atomic; separate billing contact email.

**Platform admins**: separate table, login, JWT audience and admin hostname; roles `super_admin | support | billing | readonly`; MFA mandatory; at least two active super admins in production; creating/promoting a super admin needs a second super admin's approval (`approval_requests`, 4-eyes) and fresh step-up; no self-approval or self-escalation; bootstrap CLI only when no admin exists; sealed break-glass account with 1-hour sessions and alerts; impersonation is time-limited, reasoned, audited, visible to tenant owners, and cannot approve, post, lock or bill.

## 10. Domains and branding

- Domain types: platform subdomain, custom domain, custom subdomain. Validation: lowercase, punycode, no IPs/localhost, reserved labels blocked, global uniqueness.
- Verification: TXT token + CNAME/A check by a background job; weekly re-verification; long-unverified domains suspended.
- Certificates: issued by the app via ACME HTTP-01 only for verified domains; written atomically to `CERT_DIR/live/{domain}/`; Nginx picks the cert per handshake (`ssl_certificate /certs/live/$cert_host/…`), unknown SNI is rejected; renewal 30 days before expiry with alerts.
- Host resolution: trusted-proxy CIDRs only; normalise host; Redis cache with negative caching; reject unverified domains and inactive tenants; JWT tenant must equal host tenant.
- Branding: colours (hex), logo/favicon (validated, re-encoded), CSS variables limited to `--brand-*`; public `GET /public/tenant-config` with an allow-listed DTO, ETag and cache.

### 10.1 Nginx core config

```nginx
map $ssl_server_name $cert_host { default "invalid"; ~^(?<h>[a-z0-9][a-z0-9.-]*)$ $h; }
upstream api_upstream { server ${API_UPSTREAM}; keepalive 32; }
server { listen 80 default_server;
  location ^~ /.well-known/acme-challenge/ { proxy_pass http://api_upstream; proxy_set_header Host $host; }
  location / { return 301 https://$host$request_uri; } }
server { listen 443 ssl default_server; ssl_reject_handshake on; }
server { listen 443 ssl; http2 on; server_name *.platformdomain.com;
  ssl_certificate /certs/wildcard/fullchain.pem; ssl_certificate_key /certs/wildcard/privkey.pem;
  include /etc/nginx/snippets/proxy.conf; }
server { listen 443 ssl; http2 on; server_name ~^.+$;
  ssl_certificate /certs/live/$cert_host/fullchain.pem; ssl_certificate_key /certs/live/$cert_host/privkey.pem;
  ssl_session_cache shared:SSL:50m; include /etc/nginx/snippets/proxy.conf; }
```
`proxy.conf` overwrites `X-Forwarded-Host/Proto/For`, sets upgrade headers, `client_max_body_size 25m`; `limit_req` on `/api/v1/auth/*`; static maintenance page on 502/503/504.

## 11. Plans, entitlements and billing

Two features: **entitlements** (what a tenant may use; works without billing) and **billing** (money).

**Concepts**: *feature* (declared in manifests: `bool`, `limit` or `metered`); *plan* and immutable *plan version* (published versions never change; tenants stay on their version until moved); *add-on*; *override* (per-tenant grant with reason, ticket, expiry); *release flag* (gradual rollout); *kill switch* (ops off-switch).

**Resolution order** (highest first):
```text
1 kill switch off → disabled
2 tenant suspended/deleting → disabled except auth, billing.pay, export
3 any required feature disabled → disabled
4 conflicting plan feature enabled → disabled   (add-ons cannot declare conflicts, so adding an add-on never removes access)
5 active override → override value
6 add-ons → limits add, booleans OR
7 plan version entitlement
8 feature default
9 release flag: allow-list, else hash(tenantId‖flag) mod 10000 < rollout_bp
```
Result `{enabled, limit (null = unlimited), source, reason}`. The whole map is cached as `tenant:{id}:ent:v{entVersion}`; `entVersion` bumps on plan, override, subscription or flag change; the cache is written only if the version is unchanged after computing. `GET /me/entitlements` is the only source for the UI.

**Usage**: meters (`sum|max|count|unique|latest`), `usage_events` (integer quantities, monthly partitions, idempotency key), `usage_rollups`; `UsageService.assertWithin(meter, delta)` runs inside the create transaction under a per-tenant lock; soft-limit warning at 80% once per period; hard limit returns 402 or bills overage.

**Schema (control plane)**: `features`, `feature_flags`, `plans`, `plan_versions`, `plan_prices` (flat, per-seat, graduated, volume; per currency and interval; tax-inclusive flag), `plan_entitlements`, `addons`, `addon_prices`, `addon_entitlements`, `tenant_subscriptions` (one live subscription per tenant via partial unique index), `subscription_items`, `subscription_events` (append-only), `tenant_feature_overrides`, `usage_meters`, `usage_events`, `usage_rollups`, `coupons`, `coupon_redemptions`, `billing_invoices`, `billing_invoice_lines`, `billing_payments`, `billing_credits`, `dunning_runs`. Invoice tax is stored as generic tax lines (§15).

**Subscription states**: `incomplete → trialing → active ⇄ past_due → expired`; `active → paused → active`; `active → canceled` (at period end). Only `SubscriptionService.transition()` changes state; each transition writes an event row, bumps `entVersion` and emits an outbox event.

**Pricing** (pure functions on `libs/money`): flat; per-seat with minimum and included seats; graduated `Σ unit_i × max(0, min(q, upTo_i) − prev_i)`; volume `unit_tier × q`; proration in milliseconds (credit unused, charge new, net may become a credit balance); trials; coupons (percent with floor, or fixed, then allocated to lines before tax); metered overage `ceil(over / bundle) × unit`. Upgrades apply now with proration; downgrades at period end by default.

**Invoices**: numbered gaplessly per seller entity; tax from the tax engine; PDF; immutable once issued; credit notes for corrections.

**Payments**: `PaymentPort` drivers (two gateways, manual, none); webhooks stored in `webhook_inbox` (idempotent by provider event id); state moves forward only; out-of-order events trigger a re-fetch of the canonical object. Nightly reconciliation compares local state with the gateway.

**Dunning (defaults)**: D0 `past_due` + emails, grace 14 days; retries D+1/3/5/7; D+14 read-only (writes blocked, export and pay allowed); D+30 expired and suspended; D+90 scheduled deletion.

**Downgrade preview** lists blockers (e.g. `seats 14 > 10`) with fixes; data is never deleted by a plan change.

**SaaS metrics**: MRR, ARR, new/expansion/contraction/churned MRR, logo and revenue churn, NRR, ARPA, LTV (shown as not applicable when churn is 0), trial conversion.

**Example catalogue** (editable data):

| Entitlement | Free | Starter | Growth | Business | Enterprise |
|---|---|---|---|---|---|
| seats | 3 | 10 | 50 | 200 | custom |
| maxOwners | 1 | 2 | 3 | 5 | custom |
| tasks / tasks.projects | ✓ / 2 | ✓ / 10 | ✓ / ∞ | ✓ / ∞ | ✓ / ∞ |
| tasks.sprints, .automation | ✗ | sprints | ✓ | ✓ | ✓ |
| accounting (companies) | ✗ | ✗ | 1 | 3 | n |
| accounting.tax, .inventory, .multicurrency | ✗ | ✗ | tax | all | all |
| hrms core + leave + attendance | ✗ | ✓ | ✓ | ✓ | ✓ |
| hrms.payroll | ✗ | add-on | ✓ | ✓ | ✓ |
| hrms.employees | 0 | 25 | 100 | 500 | custom |
| assets / assets.count | ✓ / 50 | ✓ / 500 | ✓ / 5k | ✓ / 50k | custom |
| assets.maintenance, .audit, .rfid | ✗ | ✗ | maint + audit | all | all |
| storage | 1 GB | 10 GB | 50 GB | 250 GB | custom |
| marketing (WhatsApp, inbox, leads) / contacts | ✓ / 500 | ✓ / 5k | ✓ / 50k | ✓ / 250k | custom |
| marketing.campaigns, .automation, .mmapi | ✗ | campaigns | all | all | all |
| custom_domain, sso, audit_export | ✗ | ✗ | domain | all | all |

Seats (logins) and HR employees are separate meters.

## 12. Events, jobs and adapters

**Outbox**: business code calls `publish(tx, event)` inside its transaction; a relay moves rows to BullMQ in order per aggregate; consumers record `event_id` in an inbox table and skip duplicates. Event envelope: `{id, type, version, tenantId, occurredAt, payload}`; payloads carry IDs, not personal data.

**Event map**

| Producer | Emits | Consumers |
|---|---|---|
| members | `member.invited/joined/removed`, `owner.promoted/demoted` | identity (revoke sessions), hrms |
| billing | `subscription.*`, `invoice.issued` | entitlements, accounting (optional) |
| tasks | `task.issue.*`, `task.worklog.added` | hrms (timesheets) |
| accounting | `acct.voucher.posted`, `acct.period.locked`, `acct.invoice.overdue`, `acct.asset.capitalised` | tasks, assets |
| hrms | `hr.employee.joined/separated`, `hr.leave.approved`, `hr.payroll.run.locked`, `hr.expense.approved` | accounting, tasks, assets |
| assets | `asset.assigned/returned/transferred/capitalised/disposed`, `asset.workorder.created` | hrms, accounting, tasks |
| marketing | `mk.contact.*`, `mk.message.*`, `mk.lead.created/transitioned/won/lost/converted`, `mk.campaign.*` | crm, commerce, accounting (attribution), tasks |

**Jobs**: queues `provisioning`, `migrations`, `email`, `notifications`, `domains`, `files`, `reports`, `billing`, `webhooks`, `events`, `payroll`, `dead-letter`. Envelope `{tenantId, requestId, actor, payload, schemaVersion, idempotencyKey}`; processors rebuild tenant context, re-check entitlements and maintenance, retry with backoff, then dead-letter with alert. Schedules are declared in manifests (renewals, usage flush, accruals, SLA timers, cert renewal, domain re-verify, audit anchors, retention purge, backup pruning, restore tests, reconciliation, verifiers). Bull Board on the admin host only.

**Adapters**: each external dependency is a port (interface + DI token) with drivers chosen by `<PORT>_DRIVER`. Drivers validate config with Zod, implement `healthCheck()`, normalise errors (`NOT_FOUND`, `UNAVAILABLE`, `RATE_LIMITED`, `INVALID`, `FORBIDDEN`), and pass a shared contract suite. Retries, timeouts, circuit breaking and metrics are wrappers, not driver code.

| Port | Drivers |
|---|---|
| StoragePort | s3 (S3/R2/MinIO), local |
| MailPort | smtp, ses, resend, console |
| WhatsAppPort | cloud-api (Graph API, pinned version), fake |
| MessagingPort (SMS) | sms providers, noop |
| AiAgentPort | none (default), pluggable drivers |
| PaymentPort | gateway A, gateway B, manual, none |
| EDocumentPort | clearance, network exchange, real-time reporting, archive-only, fake |
| BankStatementPort | CSV, XML statement formats, fixed-width |
| SalaryPaymentFilePort | bank bulk-payment formats, wage-protection formats |
| StatutoryFilingPort | renderers per filing definition |
| LabelPrinterPort / RfidReaderPort | pdf-sheet, zpl, fake / vendor drivers, fake |
| BackupTargetPort, SecretsPort, CryptoPort | local/s3 · env/file/cloud · local-key/KMS |
| AcmePort, DnsPort, CertStorePort | letsencrypt/zerossl/fake · node-dns/doh/cloudflare · disk |
| AuditSinkPort, ScanPort, BreachedPasswordPort, OAuthProviderPort, ReportExportPort | db/worm/syslog · clamav/noop · k-anon/noop · google · pdf/xlsx/csv/xml |

Outbound HTTP (webhooks, automation, e-documents, banks) goes through an egress-safe client: allow-list and private/metadata IP blocking.

## 13. Files, notifications and audit

**Files**: keys `tenants/{tenantId}/{module}/{yyyy}/{uuid}` (user file names stored in DB only); presigned URLs (S3) or HMAC-signed tokens (local); MIME + magic-byte checks; size limits by plan; malware scan with quarantine; per-tenant byte usage; `storage:migrate` between drivers with checksums.

**Notifications**: email via queue with idempotency keys; logic-less, sanitised templates with tenant branding and plain-text fallback; in-app notification centre; per-user preferences and digests.

**Audit**:
- Taxonomy: authentication, authorisation, tenant lifecycle, domains, configuration, business data changes (`@Audited()`), sensitive reads and exports, privacy actions, admin operations (migrations, backups, maintenance, impersonation, break-glass), security events.
- Record: `seq, ts, stream, actor_type, actor_id, ip, user_agent, tenant_id, action, resource, outcome, request_id, metadata (allow-listed keys), prev_hash, hash`; `hash = SHA256(prev_hash ‖ canonical_json(record))` per stream.
- Append-only: runtime role has INSERT/SELECT only; trigger blocks UPDATE/DELETE; daily anchors exported to WORM storage; verify endpoint and scheduled check.
- No request bodies or raw personal data; actors as UUIDs. Retention ≥ 400 days hot, then archive. Reading audit logs is itself audited.

## 14. Operations: maintenance, backups, migrations

**Flow**: `plan (dry-run) → confirm (step-up, reason, optional 2nd approver) → preflight → enter maintenance → drain → backup → verify backup → apply (parallel, per-tenant lock) → verify schema → exit maintenance → report`; on failure: `continue | abort | restore`.

- **Maintenance mode**: `maintenance_windows` in DB (source of truth) with Redis fast path; middleware after tenant resolution returns `503` + `Retry-After`; always allowed: health, admin host, ACME, public tenant-config (with banner info). Exposure `rolling` (only migrating tenants) or `platform-wide`. Inbound webhooks stored and acknowledged with 202, replayed after exit. Drain waits for in-flight work, then terminates only that tenant's backends. Tenant jobs are delayed, not failed. Failed tenants stay in maintenance until retried, restored or force-exited (audited).
- **Backups**: tenant scope `pg_dump -Fc` of the tenant's tables + JSON manifest of its control-plane rows; full scope `pg_dump -Fd -j N`. Pipeline: dump → sha256 → encrypt → upload → verify (`pg_restore --list`, sample restore) → record. A run cannot apply without verified backups (no production override). Retention ≥ 14 days, longer after destructive steps.
- **Apply**: each step in its own transaction with `lock_timeout` and retries; destructive steps need approval; verification compares introspection with templates and runs a smoke query per tenant.
- **Restore**: recreate the tenant's tables from the dump in one transaction, reload control-plane rows, replay the erasure ledger, verify, exit maintenance.
- **Admin API**: status matrix, plan, run (scope, exposure, concurrency, failure policy, schedule), live progress (SSE), cancel, retry, restore, report, manual maintenance on/off. "Run all" needs typed confirmation `MIGRATE ALL`.
- **Disaster recovery**: WAL archiving (pgBackRest or wal-g) for point-in-time recovery; nightly control-plane dump; weekly automated restore test; targets RPO 15 min, RTO 4 h.

## 15. Tax engine

`libs/tax-engine` is pure and jurisdiction-neutral. Code implements **tax archetypes**; rule packs supply jurisdictions, rates, thresholds, document rules and return layouts. Ready-made **presets** ship in `rules/presets/*`; **GST is enabled by default** for new companies. Presets are immutable and customised by cloning. All values in presets are defaults that a qualified tax adviser must verify before use with real tenants.

### 15.1 Concepts

| Concept | Meaning |
|---|---|
| Jurisdiction | opaque code in a tree (nation → region → locality → district) with timezone, currency, locale |
| Registration | entity's registration for a tax type in a jurisdiction (number, scheme: regular/composition/group, dates) |
| Tax type | an archetype instance: components, rate classes, rules |
| Component | separately reported/payable part (e.g. CGST and SGST) |
| Rate class | standard, reduced-n, zero, exempt, out-of-scope, special-n — each with dated rates |
| Product tax code | goods/service classification code (e.g. HSN, SAC) mapped to rate classes |
| Tax line | stored result: `(document line, tax type, component, jurisdiction, rate class, rate_bp, base, amount, recoverable, reverse_charge, rule_set_version, explanation)` |

### 15.2 Archetypes

| Code | Archetype | Key behaviour |
|---|---|---|
| A1 | Multi-stage tax with input credit (GST/VAT) | single or split components; place of supply; intra vs inter region; reverse charge; credit eligibility, blocked credit, apportionment; credit utilisation matrix; levies (cess); returns |
| A2 | Single-stage sales/use tax | stacked jurisdiction layers by ship-to; economic nexus thresholds (revenue and/or transactions); exemption certificates; use tax; no input credit |
| A3 | Withholding on payments | sections; single and annual thresholds; higher rate without payee ID; deposits; certificates; information returns |
| A4 | Collection at source | seller collects on specified goods/thresholds |
| A5 | Duties (excise, customs) | specific per unit, ad valorem, mixed; duty stacking; included in base of A1 |
| A6 | Corporate income tax | banded rates; special regimes with de-minimis tests; adjustments; loss carry-forward; deferred tax |
| A7 | Service tax | single-stage on services; abatement %; full or partial reverse charge; cess on tax; point of taxation |
| C | Custom tax | user-defined via the builder (§15.4) |

### 15.3 Presets

| Preset | Default | Pre-configured |
|---|---|---|
| **GST** | **on** | CGST + SGST (or UTGST) intra-region, IGST inter-region and imports; compensation cess; rate classes 0/5/18/40% + nil, exempt, non-GST; HSN/SAC; place-of-supply rules; reverse charge incl. imported services; ITC eligibility and blocked credits; utilisation IGST → IGST, CGST, SGST · CGST → CGST, IGST · SGST → SGST, IGST; composition scheme; tax invoice, bill of supply, credit/debit notes; e-invoice (registration number + signed QR, reporting deadline above a turnover band) and e-way bill; outward, summary and inward-reconciliation return definitions; interest and late fees |
| VAT | off | standard/reduced/zero/exempt/out-of-scope; reverse charge on imported services; region-wise return boxes; registration thresholds; quarterly returns; network e-invoicing option |
| Excise | off | specific, ad valorem, mixed; bonded vs duty-paid stock; removal documents |
| Service tax | off | abatement by category; partial reverse charge; cess; point of taxation |
| Customs duty | off | assessable value = CIF + landing charges; basic, additional, safeguard, anti-dumping duties; surcharge on duty; import GST/VAT on value + duties; drawback; landed cost |
| Sales tax | off | stacked layers, nexus tracking, certificates, use tax |
| Withholding | off | section catalogue, thresholds, deposits, certificates |

### 15.4 Custom tax builder

Fields: name/code; kind (`tax | duty | levy | cess | surcharge | fee | withholding`); base (line net, net + selected taxes, quantity, weight, another tax); rate (percent, per unit, slab, higher-of, sum); applicability (product codes, party types, registration status, regions, document types, dates, min/max base); compounding order and `includedInBaseOf`; recoverable / non-recoverable / partial %; ledgers; rounding; inclusive pricing allowed; return-box mapping. The tax graph must be acyclic; a preview calculator must equal the engine result; used taxes can only be deactivated.

### 15.5 Pipelines

```text
Determination: registrations + nexus → tax types → place of supply / sourcing → components → reverse charge
               → exemptions → rate class per line (dated) → explanation trail
Calculation:   allocate document discounts → (inclusive? extract) → duties (lowest order)
               → taxes on value + duties → cess/surcharge on tax → round once per declared level
               → derived halves for split components → document round-off line → verify Σ tax lines
Withholding:   computed on payment documents only
```

### 15.6 E-documents

| Model | Behaviour |
|---|---|
| Clearance | submit to a government registration portal; receive registration number + signed QR; cancellation window; reporting deadline |
| Network exchange | structured UBL-style XML via accredited providers (4/5-corner); parallel reporting to the authority; phased by revenue |
| Real-time reporting / archive | issue normally, report within a deadline or keep for audit |

Status: `draft → validated → submitted → accepted | rejected → cancelled`; idempotent submit; retries; inbound documents; archive retention from rule pack.

### 15.7 Tables (prefix `tx_`, used by billing and accounting)

`tx_jurisdictions`, `tx_registrations`, `tx_product_codes`, `tx_customer_tax_profiles` (registrations, exemption certificates), `tx_custom_taxes`, `tx_lines`, `tx_nexus_tracking`, `tx_returns`, `tx_edocuments`, `tx_withholding`.

## 16. Accounting (`packs/accounting`, prefix `ac_`)

### 16.1 Accounting types supported

| Dimension | Options |
|---|---|
| Basis | accrual (default), cash, modified cash |
| Chart of accounts model | group tree (nested groups with nature), numbered ranges (1xxx assets … 9xxx tax), segmented (account + dimensions) |
| Statements | balance sheet vertical or horizontal, liquidity ascending/descending; income statement by nature or by function, optional trading section (gross profit with stock), OCI; cash flow direct or indirect; changes in equity |
| Fiscal calendar | any start month; 12 or 13 periods; 4-4-5 variants; 52/53-week |
| Entities | multiple companies per tenant; consolidation with eliminations and currency translation |
| Inventory | perpetual or periodic; FIFO, weighted average, standard cost; last-purchase for management views |
| Depreciation | straight-line, declining balance, sum-of-years, units of production; separate tax depreciation tables |
| Revenue | point in time, straight-line over time, milestones; deferred revenue schedules |
| Formats | locale number grouping (3-3 or 2-3), decimal comma/point, RTL |

Chart templates, statement layouts and document rules are **accounting profiles** in rule packs; statements are built from report definitions (sections → selectors → sign rules), so new layouts need no code.

### 16.2 Core invariants

1. Every voucher balances (Σ debit = Σ credit), per currency when foreign-currency lines exist (an FX difference line closes the gap).
2. Each line is one-sided: debit > 0 and credit = 0, or the reverse.
3. Posted vouchers are immutable; edits create a revision and re-post; deletion is cancellation with reason; locked periods reject changes.
4. Gapless numbering per (company, voucher type, series, fiscal year).
5. Single posting path: only `PostingService.post()` writes vouchers; other modules emit events; postings carry `source_type/source_id` and an idempotency key.
6. Nightly verifier recomputes balances from lines; any mismatch alerts and blocks year-end close.

### 16.3 Main tables

`ac_companies` (profile, basis, calendar, base currency, jurisdiction), `ac_fiscal_years`, `ac_period_locks`, `ac_account_groups`, `ac_ledgers` (number, tags, dimension rules, party details, credit limits), `ac_dimensions`, `ac_voucher_types`, `ac_vouchers`, `ac_voucher_lines`, `ac_line_dimensions`, `ac_bill_allocations`, `ac_voucher_revisions`, `ac_ledger_balances` (per ledger, month, shard — summed on read to avoid hot rows), `ac_exchange_rates`, inventory (`ac_units`, `ac_stock_items`, `ac_godowns`, `ac_batches`, `ac_stock_movements`, `ac_stock_layers`, `ac_bom`), banking (`ac_bank_statements`, `ac_bank_statement_lines`, `ac_bank_reconciliations`, `ac_cheques`), `ac_budgets`, `ac_fixed_assets`, `ac_depreciation_runs`, `ac_revenue_schedules`, `ac_deferred_tax_items`, `ac_consolidation_groups`, `ac_report_definitions`, loans and deposits (§16.6).

### 16.4 Voucher types and posting

| Voucher | Debit | Credit |
|---|---|---|
| Payment | expense / party / liability | cash or bank (+ withholding payable) |
| Receipt | cash or bank | income / party / advance |
| Contra | bank / cash | cash / bank |
| Journal | any | any |
| Sales | customer | sales + output tax components (+ round-off) |
| Purchase | purchase + input tax components | supplier (reverse charge adds self-assessed lines) |
| Credit note / Debit note | reversals of sales / purchases with tax | |
| Reversing journal | journal that auto-reverses on a future date | |

### 16.5 Calculations

```text
Balance (Dr +, Cr −):  closing = opening_signed + Σ debit − Σ credit (posted, date ≤ asOf)
Trial balance:          Σ closing over all ledgers = 0
Gross profit (trading): Sales + Direct income + Closing stock − Opening stock − Purchases − Direct expenses
Net profit:             Gross profit + Indirect income − Indirect expenses
Balance sheet:          Assets = Liabilities + Equity (+ current-year result until close)
Weighted average:       new_avg = (q_on_hand × avg + q_in × rate_in) / (q_on_hand + q_in); issue at avg
FIFO:                   consume oldest layers; backdated receipts trigger re-costing per item
Rounding residue:       separate valuation-adjustment movement (never edit a posted movement)
Ageing:                 age = asOf − (bill_date + credit_days); buckets not due | 1–30 | 31–60 | 61–90 | 90+
Overdue interest:       outstanding × rate × days / year-basis (actual/365, actual/366, actual/actual, 30/360)
FX:                     gain/loss = fc_settled × (settlement_rate − booking_rate); period-end revaluation reverses next day
Depreciation:           SLM (cost − salvage)/life pro-rata; WDV opening × rate; disposal gain = proceeds − carrying amount
Bank reconciliation:    book balance ± uncleared items ± bank errors = statement balance (difference must be 0)
Corporate tax:          accounting profit ± adjustments → taxable → banded rates; deferred tax = Σ temporary differences × rate
Ratios:                 current, quick, gross/net margin, debt-equity, inventory turnover, ROCE, DSO, DPO
Year-end close:         checks → closing journal → next-year openings for real accounts → lock; reopen needs approval
```

### 16.6 Loans, mortgages and deposits (`accounting.financing`)

Tracks money borrowed, lent and deposited, with schedules, interest accruals and automatic postings. All schedule math lives in `libs/finance-math` (shared with HR employee loans).

**Instrument types**

| Side | Instruments |
|---|---|
| Borrowing (liability) | term loan, **mortgage** (secured by property/asset), vehicle/equipment loan, working-capital loan, overdraft / credit line (revolving), bullet loan, loan from directors/related parties |
| Lending (asset) | loan given (customer, related party, employee), inter-company loan |
| Deposits placed (asset) | **fixed/term deposit**, **recurring deposit**, call/notice deposit, security deposit given (rent, utilities), margin money |
| Deposits received (liability) | customer/security deposit received, retention money |

**Terms model** (`ac_fin_instruments`): counterparty, principal, currency, start date, tenure, rate type (`fixed | floating`) with benchmark + spread and reset dates (`ac_fin_rate_history`), compounding (`none | monthly | quarterly | half-yearly | yearly`), day-count convention, repayment type, frequency, moratorium (interest-only or capitalised), fees (processing, prepayment penalty %), collateral link (asset or property record in the Assets module), covenants (ratio thresholds with review dates), ledger mapping (principal, interest expense/income, accrued interest, fees, withholding).

**Repayment types**

| Type | Rule |
|---|---|
| Reducing-balance EMI | `EMI = P × r × (1+r)^n / ((1+r)^n − 1)`, `r` = period rate; `r = 0 → P/n` |
| Equal principal | principal `P/n` each period + interest on outstanding |
| Flat rate | interest on original principal for whole tenure, spread evenly |
| Interest-only + balloon / bullet | interest each period, principal at maturity |
| Step-up / step-down | EMI changes at defined points |
| Custom schedule | user-entered or imported rows |
| Revolving | drawdowns and repayments; interest on daily balance |

**Schedule rules**: each row `(due_date, opening, interest, principal, payment, closing)`; rows are rounded per `libs/money`; the final row clears the balance to exactly zero. A rate reset, prepayment or restructure creates a **new schedule version** from that date; earlier rows never change. Prepayment option: reduce EMI or reduce tenure. Effective interest rate (fees amortised over the life) is available for reporting.

**Deposits**

```text
Fixed deposit maturity (compounded):  M = P × (1 + R/m)^(m × t)   (R annual rate, m compounding per year, t years)
Simple-interest deposit:              M = P × (1 + R × days / year_basis)
Recurring deposit:                    Σ instalment_k × (1 + R/m)^(m × t_k)   (each instalment compounds for its remaining time)
Premature closure:                    interest recomputed at the applicable lower rate for the actual period, minus penalty %
Auto-renewal:                         new instrument at renewal rate with principal (+ interest if reinvested)
Withholding on interest:              via tax engine A3 when thresholds are crossed
```

**Postings (automatic via `PostingService`)**

| Event | Entry |
|---|---|
| Loan received | Dr Bank / Cr Loan liability (fees: Dr Prepaid/Expense) |
| Interest accrual (month end, day-count) | Dr Interest expense / Cr Accrued interest |
| Instalment paid | Dr Loan liability (principal) + Dr Accrued interest / Cr Bank |
| Loan given / repayment received | mirror of the above with interest income |
| Deposit placed / matured | Dr Deposit / Cr Bank → Dr Bank / Cr Deposit + Interest income (− withholding receivable) |
| Deposit interest accrual | Dr Accrued interest receivable / Cr Interest income |
| Reclassification (year end) | current portion of borrowings (due in 12 months) shown separately from non-current |

**Operations**: due-date reminders; overdue tracking with penal interest; lender/bank statement reconciliation; covenant breach alerts; maturity and renewal alerts; reports: loan register, deposit register, repayment schedule, interest certificate, maturity ladder, current vs non-current split, effective cost of borrowing.

### 16.7 Other accounting capabilities

Bill-by-bill receivables/payables; banking and reconciliation with statement import; dimensions/cost centres; budgets (warn/block); tax lines on vouchers, returns from data-defined boxes, credit utilisation, withholding, sales-tax nexus, imports and customs landed cost, excise, service tax; e-documents; inventory and valuation; multi-currency; fixed assets (book + tax); revenue recognition; consolidation; imports (opening balances, masters, vouchers) and audit-trail export.

**Permissions**: `acct.company.manage`, `acct.master.read|write`, `acct.voucher.<type>.create|edit|cancel|view`, `acct.voucher.post` (maker-checker), `acct.report.read`, `acct.period.lock`, `acct.tax.file`, `acct.bank.reconcile`, `acct.financing.manage`, `acct.year.close`, `acct.audit.read`. Accounting records keep a statutory retention floor; erasure requests anonymise contact fields only.

## 17. HRMS and payroll (`packs/hrms`, prefix `hr_`)

Sub-modules are separately entitled: core, leave, attendance, payroll, recruitment, onboarding, performance, learning, expenses, helpdesk. Employees and logins are separate: `hr_employees.membership_id` is optional.

### 17.1 Scope

| Sub-module | Capabilities |
|---|---|
| Core HR | legal entities, locations, departments, designations, grades; employee master; generic identifiers (type with format, checksum, mask, storage = token/encrypted/hash); documents with expiry; employment history; family/nominees; bulk import; org chart; self-service profile with approval |
| Leave | types (day/half/hour), policies, accrual, carry-forward, encashment, holidays by location, comp-off, approvals, team calendar |
| Attendance | shifts, rosters, punches (web/mobile/device/import; optional geofence and selfie with consent), derived daily status, regularisation, overtime, period lock, timesheets |
| Payroll | components and formulas, structures and revisions, pay runs, statutory deductions, income-tax withholding, declarations and proofs, payslips, payment files, loans and advances, arrears, supplementary runs, final settlement, statutory filings, accounting journal |
| Others | recruitment (requisition → offer → employee), onboarding/offboarding checklists (can spawn tasks), performance (goals, cycles, 360, calibration), learning, expenses, letters, policies, helpdesk, announcements, analytics |

Employee asset custody comes from the Assets module through events (§19).

### 17.2 Payroll engine

```text
1 open period → lock attendance → freeze inputs
2 per employee (chunked jobs; the run stays "calculating" until every chunk finishes and totals reconcile):
  a salary revision in effect (split-month revisions prorated by days)
  b payable days / loss-of-pay days
  c components in dependency order (cycle = configuration error)
  d inputs, arrears, reimbursements, overtime
  e statutory: wage bases → contributions → regional taxes → provisions
  f income-tax withholding
  g loan EMIs and recoveries (cap so net ≥ configured minimum; shortfall carried forward)
  h round per component rule; net = earnings − deductions
3 validation flags (negative net, missing bank/ID, large variance)
4 review: variance report, holds, exclusions
5 approve (maker-checker) → immutable payslips → payment file → publish
6 lock → outbox event → accounting journal (idempotent per run)
```
Each run stores a `rule_snapshot` (rule-set versions, component definitions, inputs) so results are reproducible. Corrections go through supplementary runs or reversal + re-run.

**Formula language**: sandboxed expressions (`min, max, round, floor, ceil, if, slab`), variables are component codes and attendance facts; exact `Rational` arithmetic; rounding only at the component boundary; depth/size limits; validated at save with test inputs.

**Proration**: `paid_days = days_in_period − lop_days`; `prorated = round(monthly × paid_days / days_in_period)` for components flagged `prorateOnLop` / `prorateOnJoinExit`; `days_in_period` = calendar | 30 | 26 | working days.

### 17.3 Statutory archetypes

| Code | Archetype | Formula / parameters |
|---|---|---|
| S1 | Contribution with monthly wage ceiling, employer split into funds | `ee = round(rate × min(wage, ceiling))`; employer funds with own caps, remainder rule |
| S2 | Contribution with annual wage cap | applies until YTD wage reaches cap |
| S3 | Employee-only extra rate above an annual threshold | no employer match |
| S4 | Eligibility-ceiling contribution with contribution periods | eligible if gross ≤ ceiling at period start; coverage to period end; round up |
| S5 | Regional slab tax | slab lookup on gross; special month amount; annual cap; by work location |
| S6 | Fixed welfare fund | fixed employee/employer amounts by frequency |
| S7 | Banded employer pension with third-party share | rates by salary band; contribution salary fixed yearly or monthly |
| S8 | Employer unemployment tax | wage base per year, rate, credit |
| S9 | Service benefit, days-per-year tiers | e.g. 21 days for years 1–5, 30 days after; daily = basic/30; cap; pro-rata |
| S10 | Service benefit, fraction-per-year | `wage × 15/26 × completed_years`; minimum years; rounding of service; cap |
| S11 | Statutory bonus | eligibility ceiling, calc-wage ceiling, min/max % |
| S12 | Leave encashment | `days × wage / divisor` |
| S13 | Overtime | multiplier by day type, hourly divisor, blocks, caps |
| S14 | Health-insurance (mediclaim) premium | see §17.5 |

**Wage definitions** are data: selectors over component tags (e.g. basic + dearness + retaining), with an optional exclusion cap (if excluded components exceed X% of remuneration, the excess is added back).

**Income-tax withholding**

| Code | Method |
|---|---|
| W1 | Annualised projection, recomputed each run: projected income → regime deductions and exemptions → slabs → rebate (with marginal relief) → surcharge (with marginal relief) → cess → `(annual − withheld) / months remaining`; never negative; excess carried to the annual certificate |
| W2 | Per-period tables / percentage method by filing status, standard deduction, credits, extra withholding, supplemental flat rate |
| W3 | Flat final withholding |
| W4 | No personal income tax (annual statement only) |

### 17.4 Payroll presets (`rules/presets/payroll-*`)

| Preset | Archetype | Defaults (verify with an adviser) |
|---|---|---|
| **PF** | S1 | employee 12%; employer 12% split into EPS 8.33% of min(wage, 15,000) (capped) and EPF = 12% − EPS; EDLI 0.5% of capped wage; admin charges 0.5% (employer cost); "contribute on actual wages" option; VPF (employee voluntary, no match); nearest-unit rounding per share |
| **ESI** | S4 | eligible if gross ≤ 21,000/month (higher for persons with disability); employee 0.75%, employer 3.25%; two six-month contribution periods; round up |
| **PT** | S5 | slab tables per region/work location; **WBPT** preset: ≤ 10,000 nil · 10,001–15,000 → 110 · 15,001–25,000 → 130 · 25,001–40,000 → 150 · > 40,000 → 200; annual cap 2,500; **custom PT slabs** via the slab editor |
| **LWF** | S6 | fixed employee/employer amounts by region and frequency |
| **Gratuity** | S10 | 15/26 × last wage × completed years; ≥ 5 years; > 6 months rounds up; cap 20,00,000; monthly provision |
| **Bonus** | S11 | eligibility wage ≤ 21,000; calc wage = min(wage, max(7,000, minimum wage)); 8.33–20% |
| **Mediclaim** | S14 | below |
| **End-of-service (days)** | S9 | 21/30 days basic per year; daily = basic/30; cap two years' wage; ≥ 1 year |

**Custom PT slab editor**: slabs per region with from/to gross, amount, exemptions (gender, age, disability), special-month amount, frequency (monthly/half-yearly/yearly), annual cap, effective dates; gaps and overlaps rejected; preview against sample salaries; CSV import/export.

### 17.5 Mediclaim (health-insurance) deductions

| Setting | Options |
|---|---|
| Policy | insurer, policy number, period, plan, sum-insured tiers |
| Coverage | self · self + spouse · family · parents top-up; premium per tier |
| Premium mode | fixed monthly deduction, or annual premium amortised over remaining policy months (`allocate()`, sums exactly) |
| Split | employee % / employer %, or fixed amounts per tier |
| Join / exit | prorate by remaining months; optional recovery of unamortised employee share at exit |
| Employer share | payroll cost; taxable benefit if the rule pack says so |
| Tax | employee-paid premium flows into the declaration section defined by the rule pack, with cap; no double claims |
| Enrolment | open-enrolment window; life events (marriage, birth) change tier mid-year |

### 17.6 Employee loans and advances

Salary advances and loans use `libs/finance-math` (same as §16.6): EMI or equal-principal schedules, interest (optional), final instalment clears to zero, deduction through payroll, recovery in final settlement, below-market interest benefit computed when the rule pack defines it.

### 17.7 Other calculations

```text
Attendance:  worked = last_out − first_in − breaks; present ≥ full_day_min; half_day ≥ half_day_min; late = max(0, in − (shift_start + grace))
Geofence:    haversine distance ≤ radius (accuracy-adjusted)
Leave:       monthly accrual = annual / 12; join month prorated, rounded to 0.5 day; carry forward = min(balance, cap); balance = Σ ledger
Arrears:     Σ over past periods (new − old) × proration; statutory recomputed on arrears
Settlement:  last-month pay + leave encashment + service benefit + pro-rata bonus + reimbursements ± notice pay − recoveries (loans, assets) ± tax
Analytics:   headcount, attrition (separations / average headcount), absenteeism, overtime cost %, cost per hire, leave liability, payroll cost
```

**Payroll → accounting**: on `hr.payroll.run.locked`, one journal: Dr salaries (by component group/department), employer contributions and provisions; Cr salary payable, contribution payables, regional tax payable, withholding payable, loan recoveries, other deductions. Mapping table per tenant; missing mappings block the lock. Without accounting, a journal export file is offered.

**Privacy and roles**: Employee (self-service), Manager (team, no salary), HR Admin, Payroll Admin (identifiers masked unless permitted), HR Head, Auditor (read-only, masked), Recruiter. Manager scope via a reporting closure table. Salary and identifier tables have their own permissions; every salary view/export and identifier reveal is audited; bulk exports need step-up.

**Payroll test gate** before any real salaries: ≥ 60 golden payslips per enabled preset (ceilings, slab boundaries, ESI edge at the ceiling, mid-month join/exit, loss of pay, arrears, bonus month, loan EMI, mediclaim amortisation, settlement with service benefit, negative net), property tests, two parallel cycles against a trusted payroll, adviser sign-off.

## 18. Tasks (`packs/tasks`, prefix `tk_`)

| Area | Capabilities | Tier |
|---|---|---|
| Projects | key, lead, members and roles, archive, templates | MVP |
| Issues | types (epic > story/task/bug > sub-task), fields, custom fields, links, attachments, watchers, comments with mentions, full field history | MVP |
| Workflows | statuses in categories (to do / in progress / done), transitions with conditions, validators, post-functions | MVP |
| Boards | Kanban with WIP limits and swimlanes; Scrum | MVP / Growth |
| Search | filters, saved filters, a safe query language (parsed to an AST, whitelisted fields) | MVP / Growth |
| Planning | backlog ranking, sprints, capacity (uses approved leave via events), releases, roadmap | Growth |
| Time | worklogs, estimates, timesheets | Growth |
| Automation | trigger → conditions → actions; recursion guard (depth 5); rate limits; run log | Growth |
| SLA | business-hour calendars, holidays, pause rules, breach alerts | Business |
| Reports | burndown, burnup, velocity, cumulative flow, control chart, workload | Growth |

The workflow engine, fractional rank and query language live in `libs/kit` so Marketing leads reuse them without importing this pack.

Rules: issue numbers via a row-locked counter on the project; issue key stored (`WEB-123`) and kept in a key history on project rename; ordering by fractional rank strings with a rebalance job; history one row per changed field; notifications debounced per change group.

Formulas: ideal burndown `P0 × (1 − d/|D|)`; velocity = points done in sprint; forecast `ceil(backlog / avg velocity)`; lead time `resolved − created`; cycle time `resolved − first in-progress`; SLA elapsed in business minutes minus pauses.

## 19. Asset management (`packs/assets`, prefix `as_`)

| Area | Capabilities | Tier |
|---|---|---|
| Register | categories with custom fields, assets (make, model, serial, purchase data, vendor, warranty), components (parent/child), photos, documents, bulk import | MVP |
| Locations | site → building → floor → room, geo, managers | MVP |
| **Tagging** | opaque non-guessable tag codes with check digit; Code128 / QR / DataMatrix; label templates; PDF sheets and thermal (ZPL) printing; **RFID/NFC** encoding and reads; re-tagging voids old tag | MVP / RFID Business |
| Scanning | mobile PWA with camera, bulk scan, offline queue, quick actions | MVP |
| Custody | assign to employee, department, location or project; check-in/out with due dates; acknowledgement and signature; transfers with approval | MVP |
| Maintenance | preventive plans (time, usage, meter), work orders, parts and labour cost, vendors, contracts, downtime | Growth |
| Physical audit | campaigns, scan sessions, found / missing / misplaced / unexpected, approved adjustments | Growth |
| Finance | capitalisation to accounting fixed assets, book value read model, disposal gain/loss, **collateral for mortgages/loans (§16.6)** | Growth |
| Coverage | warranty, insurance, leases, maintenance contracts, claims, renewal alerts | Growth |
| Consumables / IT | spare parts stock; software licences and seat compliance | Business |

**Lifecycle**: `requested → ordered → received → in_store ⇄ in_use ⇄ under_maintenance → retired → disposed`; `lost/stolen` with recovery to `in_store`. One active custodian per asset (partial unique index). Disposed assets are read-only; IT assets need a data-wipe certificate before disposal when the category requires it.

**Tables**: `as_categories`, `as_locations`, `as_assets`, `as_asset_history`, `as_tags`, `as_label_templates`, `as_assignments`, `as_transfers`, `as_maintenance_plans`, `as_meter_readings`, `as_work_orders`, `as_audits`, `as_audit_scans`, `as_audit_results`, `as_coverages`, `as_disposals`, `as_consumables`, `as_licences`.

**Tag scan URL** `https://<tenant-domain>/a/<tag_code>` resolves only for signed-in users with permission; others see a neutral page.

**Formulas**: TCO = purchase + maintenance + coverage + licences − disposal proceeds; utilisation = in-use days / (period − maintenance days); MTBF, MTTR; next preventive due by calendar or meter; audit accuracy = found / (found + missing + misplaced).

**Permissions**: `assets.read|write`, `assets.tag.print`, `assets.assign`, `assets.transfer.approve`, `assets.maintenance.manage`, `assets.audit.run|approve`, `assets.dispose`, `assets.report.read`, `assets.admin`.

## 20. Marketing and leads (`packs/marketing`, prefix `mk_`)

Full design: [`docs/modules/MARKETING.md`](modules/MARKETING.md).

| Area | Summary |
|---|---|
| WhatsApp connection | Tenants connect their own WhatsApp Business Accounts through Embedded Signup; the platform calls the WhatsApp Cloud API directly through `WhatsAppPort` with one pinned Graph API version (`WA_GRAPH_VERSION`, initially v27.0) |
| Marketing sends | All marketing-category templates go through the **Marketing Messages API** (`/marketing_messages`, formerly MM Lite) with TTL, max price and optimisation options; utility, authentication and service messages use `/messages` |
| Identity | Contacts are keyed by **business-scoped user ID (BSUID)**; phone numbers and **usernames** are optional attributes; identity changes (`user_changed_user_id`, `user_changed_number`) link old and new IDs; business usernames are managed through the Username API |
| Messages | text, image, video, audio, document, sticker, location, contacts, reactions, interactive buttons/lists/CTA URL/Flows/location request/contact-info request, catalog, templates (incl. carousel, coupon, limited-time offer); read receipts and typing indicators |
| Campaigns | segments (query language), schedules, throttling per number, quiet hours, frequency caps, A/B variants, cost estimates from dated rate cards, attribution and ROI |
| Inbox | shared team inbox, assignment, customer-service-window and free-entry-point timers, canned replies, notes, SLAs |
| Auto-respond | rules (keywords, button payloads, business hours, first message, opt-out), versioned chatbot flows, WhatsApp Flows forms, human hand-off, optional AI agent via port; loop guard and budget cap |
| Leads | Jira-like: pipelines as workflows, keys (`LEAD-123`), Kanban boards, saved views, per-lead page (conversation, activity, tasks, files, details), scoring, assignment rules, dedupe/merge, conversion events |

Key rules: webhook signature verification and idempotent processing by message id; message status only moves forward; inbound media copied to storage at once; per-number priority queues (inbox before automation before campaigns); opt-in required for marketing; every outbound message stores category, billable flag and estimated cost in minor units; error handling is data-driven.

Permissions: `marketing.number|username|template|inbox|campaign|automation|flow|contact|lead|pipeline|report|admin.*`. Roles: Marketing Admin, Campaign Manager, Sales Manager, Sales Agent, Support Agent, Viewer.

## 21. Frontend and UI components

App: `apps/web`, serving tenants and, on the admin hostname, platform admins; React + Vite + TypeScript, TanStack Query, forms from shared Zod schemas, design system in `libs/ui`. Rules: tokens only (tenant brand via CSS variables), WCAG 2.2 AA, keyboard-first, ICU messages, CLDR formats, RTL, `can()` from `/me/entitlements` as the only feature gate, money only through `MoneyInput`/`MoneyDisplay`, initial JS ≤ 250 KB gzip per shell, virtualised long lists, Storybook with every state, axe in CI.

| Group | Components |
|---|---|
| Foundations | design tokens, ThemeProvider (light/dark/high-contrast/brand), LocaleProvider (locale, timezone, currency, grouping, direction), icons, layout primitives (Box, Stack, Inline, Grid, Container), typography, a11y utilities |
| Inputs | Button set, TextInput, TextArea, PasswordInput, SearchInput, **MoneyInput**, **MoneyDisplay**, PercentInput/RateInput (bp), Number/QuantityInput, Select, Combobox, MultiSelect, TagInput, Checkbox, Radio, Switch, SegmentedControl, Date/Time/Range pickers, FiscalPeriodPicker, Phone/Email/Address inputs, IdentifierInput (validate + mask), FileUpload/Dropzone (camera on mobile), RichTextEditor, FormulaEditor, **SlabTableEditor** (tax/PT/tier slabs with gap/overlap checks), ColorPicker, SignaturePad, form engine |
| Data display | DataGrid (server paging, saved views, bulk actions, export), TreeGrid, LedgerTable (Dr/Cr, running balance), StatementView, PivotTable, KeyValue, Badge/StatusPill, Avatar, Card/StatCard, Timeline/ActivityFeed, Empty/Error/PermissionDenied/UpgradeRequired states, Skeleton, Progress, Tooltip/Popover, DiffViewer, Charts, Calendar/TeamCalendar/Roster, Gantt, OrgChart, Map with geofence |
| Navigation | AppShell, SideNav (entitlement-aware), Tenant/Company/Entity switchers, Breadcrumbs, Tabs, Stepper/Wizard, Pagination, CommandPalette, PageHeader, SplitView, Drawer, GlobalBanner (maintenance, past-due, read-only, impersonation) |
| Feedback | Dialog, ConfirmDialog (typed confirmation), StepUpAuthDialog, Toast, InlineAlert, NotificationCenter, ApprovalPanel |
| Platform | PlanCard, PlanComparison, UsageMeter, EntitlementInspector (value + source), FlagRollout, ProrationPreview, InvoiceView, SubscriptionTimeline, MigrationWizard + live progress, AuditChainStatus, TenantHealthCard, TaxPresetSelector, RulePackPicker |
| Tasks | IssueCard, KanbanBoard, BacklogList, IssueDetail, TransitionButton, QueryEditor, SprintHeader, Burndown/Velocity charts, WorklogDialog, SLAIndicator, AutomationRuleBuilder |
| Accounting | VoucherEntryGrid (keyboard-first, live balance), TaxBreakdown (with "why this tax"), CustomTaxBuilder (graph + preview), BillAllocationDialog, ReconciliationMatcher, AgeingBuckets, TrialBalanceView, ReturnBoxesView, EDocumentStatus, FXRateTable, DepreciationSchedule, PeriodLockControl, YearEndCloseWizard, **LoanSetupWizard**, **AmortisationScheduleTable** (versions, prepayment simulator), **DepositCard** (maturity, accrued interest), **MaturityLadder**, CovenantTracker |
| HRMS | EmployeeCard, EmployeeProfileTabs, IdentifierField (reveal with audit + step-up), LeaveBalanceCard, LeaveRequestForm, ApprovalInbox, AttendanceCalendar, PunchButton, ShiftRoster, SalaryStructureEditor (wage check), StatutoryPresetPanel (PF/ESI/PT/LWF/gratuity/bonus/mediclaim per employee), **PTSlabEditor**, **MediclaimPolicyEditor**, PayrollRunDashboard, PayslipView, TaxDeclarationForm, SettlementSheet, RecruitmentPipeline, ReviewForm |
| Marketing | ConversationInbox, ChatThread (window-aware composer, template picker, media, reactions), TemplateEditor (components, variables, preview, status), MessageTypeBuilders (buttons, list, CTA, flow, location/contact request, carousel), CampaignWizard (segment, variant, schedule, TTL, max price, cost estimate), SegmentBuilder, AutoRuleEditor, FlowBuilder canvas, UsernameSettings (availability, suggestions), NumberHealthCard (quality, limits), **LeadBoard** (Kanban per pipeline), **LeadDetail** (Jira-style header, tabs, details panel), LeadListView, PipelineWorkflowEditor, LeadMergeDialog, FunnelChart, CampaignReport |
| Assets | AssetCard, AssetRegisterGrid, AssetDetail, **TagPreview**, **LabelSheetDesigner**, **ScanView** (camera, bulk, offline badge), RfidReadList, CustodyTransferDialog, CheckOutDialog, WorkOrderBoard, MaintenancePlanEditor, AuditSessionScreen, DisposalDialog, LocationTree, TCOCard |

## 22. Library components

| Lib | Components |
|---|---|
| `common` (L0) | AppError + code registry, Result, UUID v7, branded IDs, Clock/Id ports, DomainEvent, invariant helpers |
| `money` (L1) | Money, Rational, Rate, rounding modes + increments, allocate, splitEven, prorate, convert, parse, format, ISO currency table, Zod money schema, ESLint rules |
| `time` (L1) | timezone chain, business dates, fiscal calendars (4-4-5, 52/53-week, 13 periods), business-minute calendars, day-count conventions |
| `config`, `logging`, `security` (L1) | Zod env with driver unions; Pino with context and redaction; Argon2id, HMAC, token generators, masking, check-digit algorithms |
| `database` (L2) | pool, transactions, TenantDb, table factory, DdlGenerator, `raw/` (locks, session, grants, activity, ddl-fallback, explain), introspection |
| `redis`, `queue`, `http`, `observability` (L2) | key builder, cache-aside with stampede lock, distributed lock; BullMQ facade, envelope, base processor, DLQ, scheduler registry; error filter, Zod pipe, request id, HMAC cursor pagination, idempotency interceptor; OpenTelemetry, metrics, health primitives |
| `events` (L2) | outbox, relay, inbox dedupe, event schema registry with versions |
| `adapters` (L2) | ports, drivers, wrappers (retry, timeout, circuit breaker, metrics), contract test harness, egress-safe HTTP client |
| `pack-sdk` (L3) | manifests, table templates, audit columns, migration step types, conformance checks |
| `rules-runtime` (L3) | rule-pack loader, validation, date resolution, snapshots, golden runner |
| `tax-engine` (L3) | archetypes A1–A7, custom tax validator, determination, calculation, explanation trail, return boxes, credit utilisation, withholding thresholds, preset loader |
| `ledger-core` (L3) | voucher validation, balance math, report-definition engine, ageing, interest, depreciation, valuation, FX revaluation, consolidation |
| `finance-math` (L3) | amortisation schedules (EMI, equal principal, flat, interest-only/balloon, step, revolving), deposit maturity (simple, compound, recurring), premature closure, effective interest rate, day-count accruals, schedule versioning |
| `payroll-core` (L3) | component graph, formula language, wage definitions, statutory archetypes S1–S14, withholding W1–W4, proration, arrears, settlement, presets |
| `labels` (L3) | tag codes with check digit, Code128/QR/DataMatrix encoders, label layouts, RFID EPC encode/decode |
| `kit` (L3) | workflow engine (statuses, transitions, conditions, validators, post-functions), fractional rank, query-language toolkit (AST → Drizzle), pagination, soft delete, optimistic locking, `@Audited`, `@RequiresConsent`, `@RequireStepUp`, upload pipe, streaming CSV/XLSX export, numbering client, approval client, typed state machine, logic-less template renderer |
| `testing` (L3) | Testcontainers, factories, two-tenant fixtures, contract harness, money-aware golden diffs, property generators |
| `api-client`, `ui` (L3) | generated typed client (money as strings); design system |

Shared services in features: NumberingSeries, Approval (4-eyes / maker-checker), Entitlement/Usage, Audit, File, Notification, Consent/DSR/Retention.

## 23. Security and privacy

- Fixed guard chain on every tenant route (CI scan); cross-tenant access returns 404; isolation tests generated for every table.
- Short-lived JWT with refresh rotation and reuse detection; signing-key rotation via `kid`; token tenant = host tenant.
- MFA for owners, admins and platform admins; step-up for sensitive actions; restricted impersonation.
- Secrets through SecretsPort only; secret scanning in CI.
- Field encryption (`CryptoPort`, per-tenant data keys, rotation job); tokens for national identifiers; blind index for search; masked by default; every reveal audited.
- Helmet, strict CORS from verified domains, CSRF for cookie flows, body limits, upload validation and scanning, egress allow-list.
- User-defined expressions (formulas, queries, custom taxes, report definitions) parsed to ASTs with whitelists and depth/size/time limits; never `eval`.
- Least-privilege DB roles; append-only audit with anchors.
- Privacy engine: PII declared per column in manifests (conformance-tested); consent notices and records with easy withdrawal; data-subject requests (access, correction, erasure, restriction, portability, objection, grievance, nomination) with deadlines from rule packs; erasure ledger replayed after restores; retention policies with legal holds; incident register with notification clocks from rule packs; vendor/subprocessor register; data-residency pinning (`tenants.data_region`) for database, storage and backups; quarterly access reviews and an evidence bundle for auditors.
- Secure SDLC: SAST, dependency, container and secret scans, SBOM, patch SLAs (critical 7 days, high 30 days), protected branches, required reviews, annual penetration test.

## 24. Testing

| Type | Tool | Rule |
|---|---|---|
| Unit | Vitest | pure domain; fixed clock and IDs |
| Property | fast-check | money sums, allocations, TB = 0, schedules close to zero, rank order, determinism |
| Golden | rule-pack fixtures | tax, payroll, statements, loan/deposit schedules; diffs in minor units |
| Integration | Testcontainers (PG 16, Redis) | through the guard chain with two tenants |
| Isolation | generated | every table and endpoint |
| Contract | shared suites | every adapter driver |
| E2E | Playwright | one happy path per module and every money flow |
| Load | k6 | 5k-employee payroll, 5M voucher lines, 1M issues, mixed tenants |
| Migration | runner twice + dry-run snapshot | idempotent, checksummed |

Coverage: 100% `libs/money`; ≥ 90% `tax-engine`, `ledger-core`, `finance-math`, `payroll-core`; ≥ 80% elsewhere. Flaky tests are quarantined within 24 h with an owner.

## 25. Deployment and observability

- **Mode A** (Docker Compose: nginx, api, worker, postgres, redis; only nginx publishes ports) and **Mode B** (Node on host via systemd or pm2, nginx on host, Postgres/Redis in Docker bound to 127.0.0.1). Only env vars differ (`DATABASE_URL`, `REDIS_URL`, `HTTP_BIND`, `TRUSTED_PROXIES`, `CERT_DIR`, upstream).
- Local development: `pnpm infra:up && pnpm dev`, tenants at `http://tenant1.localhost:3000`.
- Images: multi-stage, non-root, Postgres client matching server major, separate api and worker targets.
- Starting point: one 4 GB VPS + Compose; stateless app containers so API, Postgres and Redis can move to multiple nodes / managed services later. Cloudflare (or similar) in front for DNS, CDN and WAF.
- Observability: OpenTelemetry traces across api → outbox → worker; JSON logs with requestId and tenantId; dashboards for latency, errors, pool saturation, queue depth and lag, per-tenant query time, provisioning, payroll runs, posting latency, verifier results.
- SLOs: reads p95 < 300 ms, writes p95 < 600 ms, 10-line voucher posting p95 < 50 ms, 5k-employee payroll < 15 min.
- Runbooks: deploy/rollback, migrate-all, failed provisioning, domain stuck, cert failure, restore tenant, rotate secrets, payroll lock failure, verifier mismatch, Redis flush.

## 26. Release and versioning

- One SemVer version for the whole monorepo; pack schema versions are integers in pack manifests.
- `release.manifest.json` at the root (version, channel, tag, source commit, previous version, `minUpgradeFrom`, runtime requirements, control-plane migration id, pack schema versions, image names) is updated only by the release workflow; `verify-manifest` runs on every PR.
- Manual GitHub Actions workflow (`workflow_dispatch`): verify (lint, types, tests, manifest, audit) → dry run (no approval needed) → release job in a protected environment (second approver) → bump, changelog, explicit `git add`, annotated tag, atomic push → GitHub Release with manifest asset → images built from the tag with semver tags (`X.Y.Z`, `X.Y`, `X`, `latest`, `sha-*`), provenance and SBOM. Tags are never moved or deleted. See `templates/release.yml`.
- Runtime: `GET /health/version`, `platform_releases` ledger, boot guard when the schema is behind, `pnpm saas upgrade --to vX` with preflight (minimum upgrade path, requirements, backups, maintenance, migrations).

## 27. Delivery plan

Every task in `tasks/` is one PR series that is committed, deployed and switched on behind its release flag on its own. `tasks/INDEX.md` lists them in dependency order.

| Milestone | Outcome | Est. (team of 3) |
|---|---|---|
| M0 Decisions | benchmarks and spikes (catalog size, dynamic tables + DDL, nginx + ACME) | 1 week |
| M1 Foundation | monorepo, boundaries, CI, infra, `money`, `time` | 3 weeks |
| M2 Identity and tenancy | auth, RBAC, MFA, provisioning, tenant DB, outbox, audit | 5 weeks |
| M3 Operations and domains | maintenance, backups, migration orchestration, custom domains | 3 weeks |
| M4 Members and commercial | members, entitlements, plans, billing, dunning | 5 weeks |
| M5 Tax engine and presets | GST default + VAT, excise, service tax, customs, sales tax, withholding; custom tax builder | 4 weeks |
| M6 Frontend and admin | design system, app shell, admin console | 4 weeks (parallel) |
| M7 Tasks MVP | projects, issues, Kanban, search, notifications | 3 weeks |
| M8 HR core | employees, leave, attendance | 5 weeks |
| M9 Books | COA, posting, statements, tax on vouchers, inventory | 6 weeks |
| M10 Payroll | engine, PF/ESI/PT (WBPT + custom slabs)/LWF/gratuity/bonus/mediclaim, withholding, payslips, settlement, journal | 7 weeks |
| M11 Asset management | register, tagging, scanning, custody, maintenance, audits | 5 weeks (parallel) |
| M12 Finance depth | banking, returns, withholding, imports/customs, excise, service tax, FX, **loans, mortgages and deposits**, close, consolidation | 9 weeks |
| M13 Tasks and HR depth | sprints, reports, automation, SLA, recruitment, performance, learning, expenses | 6 weeks |
| M14 Compliance and hardening | privacy engine, encryption, residency, scans, load tests, deployment, PITR | 4 weeks (from M2 onwards) |
| M15 Release and packs | release workflow, upgrade command, CLI, skills, reference packs | 2 weeks |
| M16 Marketing | WhatsApp connection, BSUID identity, usernames, all message types, templates, inbox, MM API, campaigns, auto-respond and flows, Jira-like leads | 8 weeks (parallel from M7) |

Critical path: M1 → M2 → M4 → M5 → M9 → M10. Earliest value: M2 → M4 → M7 → M8 → M9 → M10 → M11.

**Gates before enabling for real tenants**: golden suites for every enabled preset; two parallel payroll cycles; adviser sign-off recorded in rule packs; load-test thresholds; a rehearsed restore.

**Working agreement**: trunk-based, short branches, Conventional Commits, PR template with acceptance-criteria evidence, one code-owner review (two for money, security and statutory code), flags default off in production, migrations additive (expand → migrate → contract for changes).

## 28. Definition of done

- [ ] Mode A and Mode B both run the platform with a seeded super admin using only env differences.
- [ ] Creating a tenant provisions only plan packs and activates it only on full success; interrupted provisioning converges on retry.
- [ ] Every table of every pack passes generated isolation tests; no tenant-prefix literals, raw SQL, `pg` imports or vendor SDKs outside their allowed folders.
- [ ] Migrations run per tenant and for all tenants with verified backups, maintenance mode and per-policy failure handling; restore rehearsed.
- [ ] Two tenants on different domains show their own branding; custom domains get certificates only after verification.
- [ ] Entitlement precedence is table-tested; add-ons never remove access; UI and API agree via `/me/entitlements`.
- [ ] Pricing, proration, coupons and invoice tax match golden cases to the minor unit; invoice numbers gapless.
- [ ] Tax presets (GST default, VAT, excise, service tax, customs, sales tax, withholding) and custom taxes pass golden fixtures; Σ tax lines = document tax.
- [ ] Random balanced vouchers keep TB = 0; statements render under every profile with equal totals; year-end openings reproduce closing balances.
- [ ] Loan and deposit schedules close exactly at zero/maturity in golden cases; accruals and instalments post once; current/non-current split correct.
- [ ] Payroll golden suites pass for PF, ESI, PT (WBPT and custom slabs), LWF, gratuity, bonus, mediclaim and withholding; runs reproduce from `rule_snapshot`; journal ties to payslips.
- [ ] Asset tags round-trip through every symbology; one custodian per asset; disposal and capitalisation post once.
- [ ] Audit chain verifies; runtime role cannot change audit rows.
- [ ] Privacy: DSR export covers all declared PII; erasure survives restore; retention honours legal holds.
- [ ] Release workflow dry run writes nothing; a real run creates one commit, tag, release and correctly tagged images.
- [ ] Marketing: inbound and status webhooks processed exactly once (with and without phone numbers); BSUID sends work and phone-only templates are blocked with a clear error; marketing templates always route to the Marketing Messages API; opt-out stops marketing immediately; lead numbering, workflow transitions and board moves pass fixtures.
- [ ] A pack created by the CLI works with no core changes; `lint:skills` passes.

## 29. Risks

| Risk | Mitigation |
|---|---|
| Many tables per tenant (≈160 fully enabled) | lazy pack enablement, early benchmark, per-cluster tenant ceiling, `database_target` for big tenants |
| Tenant data leakage | registry allow-list, logical names only, guard chain, generated isolation tests, no DDL for runtime role |
| Money errors | `libs/money`, lint rules, single rounding point, allocation, golden and property tests, verifiers |
| Statutory rule changes | dated rule packs, presets cloned not edited, golden tests per version, adviser sign-off |
| Payroll mistakes | maker-checker, variance review, immutable payslips, supplementary runs, parallel cycles before go-live |
| Ledger corruption | DB trigger + service checks, single posting path, nightly verifier |
| Lost or duplicate integrations | outbox, inbox dedupe, idempotency keys |
| Scope size (four ERP-class modules) | tiered scope, release flags for unfinished tiers, small deployable tasks |
| Performance at scale | chunked jobs, sharded balances, indexes, load tests at target sizes |
| Admin lockout | minimum two super admins, at least one owner per tenant, break-glass account |
| WhatsApp platform changes (versions, pricing, identity) | pinned Graph API version, contract tests with a fake adapter, version-upgrade task per release, pricing as dated data, tolerant webhook parsers |
| Messaging cost overruns | cost estimates before campaigns, budgets and caps, automation budget, dashboards |
| ORM/DDL tooling changes | pinned versions, `DdlGenerator` wrapper with fallback, DDL snapshot tests |
