# Architectural Decisions (aligned to the boilerplate)

One list of every decision, rewritten against the actual boilerplate. Status: **Adopted** (as in saas-starter), **Adapted** (kept in spirit, paths/tools changed), **Replaced** (boilerplate approach wins), **Deferred** (valid, not needed yet).
Accepted ADRs are superseded, never edited (`skills/write-adr`).

## Platform and module decisions

| ID | Area | Status | Decision for this repository |
|---|---|---|---|
| AD-01 | Repository | Adapted | pnpm workspaces monorepo with `apps/{api,web,mobile,ai}` and `packages/{contracts,ui-common}`; backend business code in `apps/api/src/modules/<key>`, cross-cutting in `apps/api/src/core`. No Turborepo and no `libs/features/packs/rules` top-level folders. |
| AD-02 | Layering | Adapted | `modules -> core`; modules never import another module's internals, only its exported service (or consume its events); `core` never imports `modules`. Enforce with ESLint `no-restricted-imports` zones. |
| AD-03 | Framework | Adopted | NestJS (API + BullMQ worker), React + Vite (web), React Native + Expo (mobile). |
| AD-04 | Tenancy | Replaced | Shared PostgreSQL 16 database, **one schema per tenant** (`tenant_<slug>`), control plane in `core`. Tables are plain-named; `withTenantDb()` sets `search_path`. The saas-starter's `t{tenantId}_` prefixed tables, `TenantTableRegistry` and per-prefix DDL generation are not used. |
| AD-05 | Identifier safety | Adapted | Schema names are produced only by tenant provisioning and validated by a strict pattern before `SET search_path`; no table or schema identifier ever comes from request input. |
| AD-06 | Data access | Adopted | Drizzle query builders only; raw SQL only in `apps/api/src/core/database/raw` with an exceptions register (`skills/add-raw-query-exception`). |
| AD-07 | Tenant DDL | Replaced | Per-module SQL migration files (`apps/api/src/modules/<key>/migrations/NNNN_*.sql`) generated/scaffolded by `pnpm generate:module\|entity`; applied by `pnpm migrate:module <key>` and `pnpm migrate:tenants`. No `DdlGenerator`, snapshots or `defineTenantTable`. |
| AD-08 | Tenant migrations | Adapted | The existing `tenant-migration-runner` applies module migrations per tenant. Additive or expand -> migrate -> contract. Add advisory locks, checksums and a backup gate as hardening. |
| AD-09 | Module enablement | Replaced | A module is enabled per tenant through its feature key (`feature.json`, `packages/contracts/src/features.ts`, feature-flags service). Enabling applies the module's migrations to that tenant's schema; disabling keeps data. `defaultEnabled: false` for new modules. |
| AD-10 | Context | Adapted | `TenantContext` is resolved by the tenant resolver middleware and held in AsyncLocalStorage; services take it as the first argument. `withTenantDb()` currently does `SET search_path` / `RESET search_path` on a pooled client and opens no transaction; multi-statement writes must use `db.transaction` inside the callback. |
| AD-11 | IDs and time | Adapted | UUID primary keys (`defaultRandom()`), `timestamptz` for system timestamps, `date` for business dates, money as `bigint` minor units + `char(3)` currency. UUID v7 and epoch-ms timestamps from the saas-starter are not adopted. |
| AD-12 | Validation | Replaced | class-validator DTOs with the global `ValidationPipe({ whitelist: true })`. Zod is not used for DTOs; rule files and DSLs are validated by their own schema checks. |
| AD-13 | Events | Adopted | Transactional outbox -> BullMQ relay with consumer inbox dedupe; payloads carry ids only. Built in `apps/api/src/core/events` (outbox, inbox, relay). |
| AD-14 | Jobs | Adapted | BullMQ worker (`worker.module.ts`) and `@nestjs/schedule` cron via `generate:cron-job`; payloads carry tenant slug + ids; processors rebuild context and re-check the feature flag. |
| AD-15 | Adapters | Deferred | External systems (e-invoice, bank files, WhatsApp, email/SMS, storage) sit behind ports in `apps/api/src/core/adapters/<port>` with env-selected drivers and a fake driver for tests. |
| AD-16 | Money | Adopted | Integer minor units, explicit rounding, exact allocation in `apps/api/src/core/money` (rules M1-M20 in `docs/architecture/MONEY.md`). Amounts cross the API as strings. |
| AD-17 | Rules as data | Adopted | Tax, payroll statutory, accounting profiles and return layouts are dated data files under `apps/api/src/modules/<module>/rules/`; code implements archetypes; presets are immutable and customised by cloning. |
| AD-18 | Numbering | Adopted | One numbering service in `apps/api/src/core/numbering`: gapless counters per (document type, series, fiscal period) using row locks. |
| AD-19 | Immutability | Adopted | Posted vouchers, issued invoices, approved payroll runs and locked periods are immutable (DB trigger in module migrations); corrections are new documents (reversal). |
| AD-20 | Entitlements | Adapted | Feature keys per tenant via the existing feature-flags service, plus RBAC permissions. Plans, usage meters and versioned billing are out of scope until a billing module exists. |
| AD-21 | Identity | Adapted | Existing `core/auth` (JWT + refresh). Hardening backlog: Argon2id, refresh rotation with reuse detection, MFA/step-up for payroll approval, period lock and bank-file download. |
| AD-22 | Platform admins | Deferred | Platform super-admin exists (`seed:super-admin`). Multiple admins with 4-eyes approvals and break-glass are deferred. |
| AD-23 | Custom domains | Deferred | Tenants resolve by subdomain / `x-tenant-id` / JWT claim. Custom domains with SNI/ACME (saas-starter ADR 0087) are deferred. |
| AD-24 | Audit | Adapted | Use the existing `core/common/audit-log.service`; add audit events for every money, payroll, permission and period-lock change. Hash chaining and WORM anchors are a later hardening step. |
| AD-25 | Operations | Adapted | Migrations run after a verified backup, rehearsed on staging (`docs/runbook.md`, `skills/run-migration-safely`). A DB-backed maintenance flag is deferred. |
| AD-26 | Privacy | Adapted | PII declared per column in `<key>.meta.ts`; statutory identifiers encrypted/tokenised and masked; DSR export/erase handlers per module (`skills/add-dsr-handler`); retention rules respect statutory retention floors. |
| AD-27 | Run modes | Adapted | Mode A: `pnpm docker:up`. Mode B: Node on host (`dev:api`, `dev:worker`, `dev:web`) with Postgres/Redis in Docker. Env-only differences. |
| AD-28 | Releases | Adapted | Lockstep versions via `scripts/release-version.js`; tag `vX.Y.Z`; CI in `.github/workflows`. Release manifests, provenance and environment approvals are later hardening. |
| AD-29 | Delivery | Adopted | Every unit of work is committable and deployable alone, behind the module feature flag when user-facing. |
| AD-30 | Large tenants | Adapted | Schema-per-tenant already allows moving a tenant schema to another database later; keep a `database_target` seam in the tenant record as a later step. |
| AD-31 | Tax | Adopted | Generic tax lines on documents (table `tax_lines`) and tax archetypes; GST preset on by default for India; custom taxes by cloning. Lives inside the Accounting module (`domain/tax`, `rules/`). |
| AD-32 | Accounting | Adopted | Single posting path; balanced per currency; period locks; sharded/derived balances summed on read; statements from report definitions. |
| AD-33 | Financing | Deferred | Loans, mortgages and deposits use `core/finance-math` with versioned schedules. Build after the Accounting core; not needed for the first CRM/People/Payroll release. |
| AD-34 | Payroll | Adopted | Statutory archetypes and withholding methods parameterised by dated rules; a `rule_snapshot` stored per run; chunked runs in the worker with a completion barrier; payroll journal posted to Accounting by event. |
| AD-35 | Assets | Deferred | Asset management is a separate future module; Accounting owns fixed-asset depreciation only if/when needed. |
| AD-36 | Shared workflow | Adapted | Shared workflow engine, fractional rank and query language live in `apps/api/src/core/workflow` and are used by Tasks and CRM pipelines (kanban: `skills/page-view-kanban`). |
| AD-37 | Frontend | Adapted | One UI kit in `packages/ui-common` (incl. `AdvancedDataTable`), i18next, lucide icons, page layouts from `skills/page-view-*`. WCAG 2.2 AA and RTL are targets. |
| BP-01 | Generator first | Adopted | Never hand-write what a generator produces: `generate:module\|entity\|crud\|frontend-module\|cron-job\|k6-scenario\|grafana-dashboard`. Show the spec, confirm, run, do not read back. |
| BP-02 | Feature-key gating | Adopted | Each module has `feature.json` and a key in `@boilerplate/contracts`; routes use `@TenantModuleController` + `@Permissions`; the web module loader loads a module only for tenants that have the key. |
| BP-03 | List endpoints | Adopted | `ListQueryDto` + `listAndCount()` returning `{ rows, total, limit, offset }`; tables are `AdvancedDataTable` with server-side search/filter/pagination only. |
| BP-04 | Bulk work in the worker | Adopted | CSV import/export and other heavy jobs run in the BullMQ worker, never in the API process. Reference module: `employees`. |
| BP-05 | Shared contracts | Adopted | Role keys, feature keys, module config types and API envelopes come from `@boilerplate/contracts`; never redeclared locally. |
| BP-06 | Error mapping | Adopted | Global `PostgresExceptionFilter` maps 23505 to 409; `assertFound()` for not-found; services do not catch unique violations. |
| BP-07 | Secrets and PII in logs | Adopted | Secrets only via `.env`/config; never log tokens or PII; jsonb custom-field values sanitised against definitions. |

## Marketing / WhatsApp decisions (Deferred, module-scoped)

| ID | Decision | Rationale |
|---|---|---|
| MK-01 | Direct WhatsApp Cloud API behind `WhatsAppPort`; tenants connect their own WABAs via Embedded Signup (platform as Tech Provider) | Tenant ownership, no intermediary lock-in |
| MK-02 | One pinned Graph API version (`WA_GRAPH_VERSION`, initially v27.0); upgrades are tasks with contract tests | Stable behaviour across releases |
| MK-03 | All marketing templates via the Marketing Messages API (`/marketing_messages`); others via `/messages` | TTL, max price, optimisation; avoids the Cloud API marketing sunset |
| MK-04 | One app-level webhook routed by `phone_number_id` | Simple, verified ingress |
| MK-05 | BSUID is the primary contact key; phone and username are attributes | Usernames can hide phone numbers |
| MK-06 | Identity-change system messages link previous and new BSUIDs | One contact across changes |
| MK-07 | Signature-verified, stored, deduplicated, asynchronous webhook processing | Retries and duplicates are normal |
| MK-08 | Monotonic message status | Out-of-order status webhooks |
| MK-09 | Inbound media copied to storage immediately | Media URLs are short-lived |
| MK-10 | Per-number priority queues and token buckets; idempotent sends | Throughput limits; fast inbox |
| MK-11 | Templates mirrored locally, synced by API and webhooks | Meta is the source of truth |
| MK-12 | Leads reuse `libs/kit` workflow/rank/query language | Jira-like leads |
| MK-13 | Opt-in required for marketing; opt-out immediate | Policy and privacy compliance |
| MK-14 | Message pricing as dated rate-card data; costs stored in minor units | Pricing changes often |
| MK-15 | Customer-service and free-entry-point windows tracked per contact per number | Avoids send errors and surprise charges |
| MK-16 | Automation loop guard, rate limits and budget caps | No reply storms or runaway cost |
| MK-17 | Optional AI agent through `AiAgentPort` (default none) with the same guardrails | Replaceable, auditable |
| MK-18 | WABA tokens encrypted and rotated; app secret in SecretsPort | Credential protection |
| MK-19 | Contacts unique per (tenant, business portfolio, BSUID) | BSUID scoping |
| MK-20 | Append-only message events with daily rollups; insights synced nightly | Fast, reconcilable reporting |
| IV-01 | Branches live in `core/org` (core tenant table and service), not a feature module | Modules cannot be always-on; People must not depend on inventory |
| IV-02 | Accounting and inventory link synchronously through ports and a registry, never imports | Stock and journal commit together; no circular module dependency |
| IV-03 | Nullable `branch_id` on `ac_vouchers`, no FK, validated by `BranchesService`, hashed only when present | Branch reports without backfilling an append-only table |
| AC-01 | Period lock changes can need a second person's approval (tenant setting, off by default) | One admin cannot reopen, post and relock alone |
| AC-02 | Party tax id history is append-only; an opening balance is a dated voucher | Old ids stay provable; no editable balances |
| AC-03 | Cost centres are append-only allocations beside voucher lines | Split lines without multiplying ledgers |
| AC-04 | A bank account owns a ledger; matches are append-only and must total the statement line | Books tie to the bank without editing posted data |
| AC-07 | Unposted vouchers live in a drafts table and post once through the posting service; approval is per kind, off by default (ADR 0128) | Posted vouchers stay append-only, and nothing unapproved changes a balance |
| RT-02 | Retail tills, shifts and cash close (proposed, ADR 0108) | Not yet accepted |
| RT-03 | Quotations and orders live in a sales module (ADR 0109) | Accepted |
| RT-04 | Issued invoices are corrected by new documents (ADR 0110) | Accepted |
| RT-05 | Online payments go through PaymentPort (proposed, ADR 0111) | Not yet accepted |
| RT-06 | Offline billing is deferred (proposed, ADR 0112) | Not yet accepted |
| RT-07 | Multiple businesses: branches inside one tenant (proposed, ADR 0113) | Not yet accepted |
| HR-02 | Employees are linked to logins explicitly (proposed, ADR 0114) | Not yet accepted |
| HR-03 | Leave and attendance are separate modules (proposed, ADR 0115) | Not yet accepted |
| HR-04 | One shared approval engine (proposed, ADR 0116) | Not yet accepted |
| HR-05 | Employee PII is encrypted; documents have their own store (proposed, ADR 0117) | Not yet accepted |
| HR-06 | Biometric and location capture need consent and are off by default (proposed, ADR 0118) | Not yet accepted |
| HR-07 | `people` replaces the `hrms` leftovers (proposed, ADR 0119) | Not yet accepted |
| HR-08 | Later HR areas are separate modules (proposed, ADR 0120) | Not yet accepted |
| 0104 | LN-01 Loans, mortgages and deposits module | Loans | Proposed |
| 0105 | PE-01 People core profile, identifiers and histories | People | Proposed |
| 0106 | PR-01 Payroll | Payroll | Proposed |
| RT-10 | Retail checklist: provider integrations are real drivers tested against mocked HTTP and stay unticked until tried with credentials | No sandbox accounts exist |
| RT-11 | Tenant API keys (hashed) and signed inbound webhooks are approved; multi-currency is foreign documents on base-currency books; backups are a local folder, restored only into a new database | User sign-off, 2026-12-25 |
| RT-12 | Cashier is a seeded role key that ranks as member; admin covers manager | No new rank to thread through guards |
| RT-13 | Sign-in history keeps no unknown emails; a tenant sees only its own members; rows go with the user or tenant, no expiry yet | No stranger's address is stored or shown |
| RT-14 | One approval limit per tenant, off by default; admins and owners bill without it; recurring invoices at or above it are refused and record why; purchase orders are not covered | The counter cannot be used to get round approval |
| RT-15 | Print layout is one per tenant; company name, address and tax numbers still follow the branch's legal entity | Per-company layouts can be added if asked |
| RT-16 | Customer emails are per tenant and off by default; one overdue mail per customer per interval, one alert per bill, one mail per receipt; receipts only from the day they are switched on | Nothing reaches a customer unless the shop asks for it, and switching on sends no backlog |
| RT-17 | Notifications send through a channel adapter and registry; email is the only channel registered. WhatsApp is added later as another adapter (MK-01) | New channels need no change to callers, queue or send log |
| RT-18 | A scheduled report goes only to the person who set it up, at their sign-in address, built with their rights on the day; no free list of recipients | Report figures cannot be sent to someone who may not read them |
| RT-19 | API keys: deny by default outside permission-checked feature routes; scopes are cut to what the maker still holds; owners and admins manage them (ADR 0127) | A leaked or forgotten key cannot administer the company or outlive its maker |
| RT-20 | Webhooks: listed events only, https to public addresses checked at send time, no redirects, signed `t.body`, retries with doubling wait, off after repeated failure; secrets sealed with `SMTP_SECRET_KEYS` under their own purpose | A tenant's address must not reach our network, and no new key set to operate |
| RT-21 | Tally: one-way XML file of a date range (ledgers placed under Tally's groups, vouchers), built in the worker; opening balances travel as their own vouchers; envelope follows Tally's published samples | A file the accountant imports needs no network path into their machine |
| RT-22 | Backups are `pg_dump` custom format plus the uploads folder, in a local folder, 14 days by default; restore only creates a new database (RT-11) | A restore cannot destroy live data |
| RT-23 | Forecasts, reorder advice and unusual-bill flags are fixed calculations over the shop's own records, read-only, tuned by `INSIGHTS_*` | Explainable, testable and needs no model or outside service |
| RT-24 | AI in retail: a local model chooses a report query from fixed lists or words computed figures; the API validates, computes dates and figures, and applies the reader's rights. New `/v1/complete` on the AI service; signed client in `core/ai` | A wrong model answer can pick the wrong report, never invent a figure or widen access |
| RT-25 | Bill scanning: local `tesseract` then the local model; values not on the page are dropped; the result only pre-fills the purchase form; the image is not stored | No paid service, and a person confirms before anything is booked |
| RT-26 | Expense account suggestion: the company's own booking history first (no model), the local model only when history says nothing; never posts | Own habits are a better guide than a model and work with AI off |
| RT-27 | Mobile offline selling follows ADR 0123: same eligibility rule and idempotency replay, shared in `@boilerplate/contracts` with the web counter; the item list is cached per company and user | One rule for what may be sold without the server |
| RT-28 | Foreign-currency documents (ADR 0129) leave out GST and e-invoice details, credit and debit notes, period-end revaluation, a rate table and foreign counter sales; rates are typed per document | Each is its own piece of work; books stay in the base currency |
| RT-29 | Shop orders (ADR 0130) are billed by a person, not automatically, and held unless the bill equals the shop total; untried against a real shop | |
| RT-30 | Third-party CRM is HubSpot, customers outward only, matched on email, from Retail (ADR 0131); untried against a real account | |

## Tasks: project statuses

- A status has a project-chosen name and a fixed category (`todo`, `in_progress`, `done`). Code asks the category (`completed_at`), never the name.
- Tasks keep the status key as text, so keys never change once made; renaming changes the name only.
- A task moved to another project keeps its status key when that project has it, else takes the first status of the same category. Transition lists do not apply to such a move.
- Status history starts at migration time: earlier changes were not recorded in a queryable form, so cycle time is only meaningful from then on.

## Tasks: private projects

- Projects stay open unless made private, so nothing anyone sees today is taken away.
- In a private project a non-member gets "not found", never "forbidden", so its existence is not given away.
- Owners and admins see every project: a private project must not become unreachable when its manager leaves.
- A CSV export can only be downloaded by the person who asked for it, since it holds what they may see.

## Tasks: dates, reporter and reminders

- The reporter is an employee, like assignees; it defaults to the creator's own employee record, and stays empty without one.
- Personal reminders are private to the person who set them and are swept every minute (`TASKS_PERSONAL_REMINDER_CRON`).
- Mail about a private project goes only to its members, owners and admins, checked when it is sent.
- In an open project anyone who may edit modules can make it private; they become its manager.

## Tasks: hierarchy and archiving

- A parent is never of a lower level than its child (goal, epic, then story/task/bug/request, then subtask); a task may still sit under a task, so existing data stays valid.
- Archived tasks stay readable by link, but leave lists, boards, work-in-progress counts and due reminders. CSV export still includes them.
- A clone starts at the workflow's beginning with its checklist unticked, and outside any sprint.

## Tasks: groups, milestones and releases

- Sections, components, categories, milestones and releases are one table with a kind; a task holds at most one of each.
- A folder is a name on a project, not a record of its own: projects with the same name sit together.
- Moving a task to another project drops its groups; removing a group keeps its tasks.
- CSV import and export do not carry groups.

## Tasks: templates and repeating tasks

- Templates are tenant-wide, so only a manager of the source project may make one. They hold no people, dates or tasks.
- A repeating task is made by the worker (`TASKS_RECURRENCE_CRON`, hourly) with its creator's access, from the content saved when it was set up.
- Occurrences are counted from the start date, so a month-end date does not drift; missed ones are skipped, not made all at once.
- Dates are compared in UTC.

## Tasks: views

- Calendar, timeline and Gantt read dated tasks from one endpoint, capped at `TASK_SCHEDULE_LIMIT` with a notice when cut.
- Charts are drawn with SVG, so no chart library is added.
- Sharing a saved view is a platform feature: anyone may share their own; only the owner changes or removes it.

## Tasks: fixes after review (2026-12-26)

- **Question:** what should happen to children when their parent moves project? **Advice:** they must not keep a parent in another project. **Chosen:** they are detached. **Why:** moving them too would move work nobody asked to move.
- **Question:** what may a swimlane drag do? **Advice:** update the grouped field or block it. **Chosen:** block drops across lanes. **Why:** simplest and reversible; the field can still be changed on the task.
- **Question:** what order to build the rest in? **Advice:** access model first, then notifications, workflow, search, collaboration, reports, intake, AI. **Chosen:** as advised. **Why:** every later reader depends on who may see a task.

## Tasks: task-level restriction (ADR 0132)

- **Question:** do assignees of a restricted task see it without being listed? **Advice:** no; allowed are listed people, creator, owners, admins and explicit managers. **Chosen:** as advised, with a hint on screen. **Why:** narrowest rule, and easy to widen later.
- **Question:** may a restricted task be repeated? **Advice:** keep the restriction on repeats. **Chosen:** refuse the repeat. **Why:** a saved schedule holds no people; refusing is simpler and reversible.

## Tasks: user groups

- **Question:** reuse the teams People now has, or add groups? **Advice:** reuse if something fits, else core groups. **Chosen:** core user groups. **Why:** People teams hold dated employee records and need the People module; access is about sign-in users and must work without it.

## Tasks: tasks shown in other projects

- **Question:** what may the other project do? **Advice:** view only; home keeps key, status, fields and edit rights; publishing from a private project needs its manager. **Chosen:** as advised, listed under "From other projects". **Why:** its status keys need not match the other board, and view only is the narrowest.

## Tasks: links when privacy changes

- **Question:** what happens to "shown in" links when a task becomes private? **Advice:** drop them. **Chosen:** removed when the home project turns private or the task moves into a private one. **Why:** otherwise a link made while it was open keeps showing it.

## Tasks: guests

- **Question:** how are guests kept out of everything else? **Advice:** default deny, not a check per route. **Chosen:** every route refuses the guest role unless marked for guests; a test calls every route as a guest. **Why:** many routes need no permission, and new ones must start closed.
- **Question:** what may a guest do in a project? **Advice:** invited projects only, read and comment at most. **Chosen:** viewer role reads, member role comments, never manages; no time logs or history; cannot mention people. **Why:** those are for the company.
- **Question:** which role key? **Advice:** a reserved one. **Chosen:** `external-guest`. **Why:** a tenant may already have its own "guest" role.

## Notifications: the send log

- **Question:** who may read the send log? **Advice:** owners and admins. **Chosen:** as advised. **Why:** it keeps what was sent to everyone, including subjects from private and restricted tasks.

## Notifications: inbox and preferences

- **Question:** how do modules tell people things? **Advice:** one `notify()` in Notifications, with the inbox row written in the event's transaction. **Chosen:** as advised, unique on event and person. **Why:** a retried event cannot tell anyone twice.
- **Question:** who may be told about a task? **Advice:** one visibility rule, not a copy. **Chosen:** each member is checked with the rule that decides whether they can open the task. Someone with an address but no login is mailed only about tasks hidden from nobody. **Why:** the copy had drifted.
- **Question:** may guests or an impersonating super admin use the inbox? **Advice:** keep it closed to guests. **Chosen:** guests are refused and see no bell; an impersonation session acts as the person, as for their other own pages. **Why:** guests are default-deny.
- **Question:** what is on by default? **Chosen:** in the app and by email, which keeps the emails sent before. Declared once in `NOTIFICATION_DEFAULTS`.

## Notifications: digests

- **Question:** on or off by default? **Advice:** off. **Chosen:** off; each person opts in. **Why:** a running worker may have real mail settings, and nobody asked for the mail.
- **Question:** how is access checked long after the event? **Advice:** modules register a check, so Notifications imports no task code. **Chosen:** as advised; anything no module can check is left out. **Why:** access may have been taken away since.
- **Question:** one sweep or a schedule per company? **Chosen:** one hourly sweep in the worker, as task reminders do, in each company's time zone, claiming each person and day first. **Why:** a company that turns the module on needs no restart, and a rerun cannot send twice. The generator's per-company stub was rewritten.

## Tasks: approval before a status

- **Question:** where is the gate? **Advice:** beside the requirement checks in create and update, not inside them, so restoring an archived task is not refused. **Chosen:** as advised. The task stays put while it waits; the rest of the same change is saved.
- **Question:** who approves? **Advice:** any one project manager, else the owner; refuse the request if nobody else could decide. **Chosen:** as advised, through a `project_managers` approver that only the tasks module sets. A tenant's own chain for `tasks.status` takes precedence.
- **Question:** what if things changed before the answer? **Chosen:** the move is made as the requester with their access as it is then; if the task moved, filled its limit or is no longer theirs, the request closes as out of date and they are told.

## Tasks: automation rules

- **Question:** whose access does a rule use? **Advice:** its owner's, looked up at run time. **Chosen:** as advised, see the task rules ADR.
- **Question:** what stops loops and repeats? **Chosen:** the chain of rules travels in the event; a rule skips its own chain and chains stop at `TASKS_RULE_MAX_DEPTH`. A unique run per rule, task and event (or waiting period) makes replays harmless.
- **Question:** how far back does a new time rule reach? **Chosen:** it applies to every open task that already qualifies, once each. Overdue backlogs are what a manager writes it for.

## Tasks: timesheets

- **Question:** what does a sheet lock? **Advice:** every add, edit and delete of time in a sent or approved week; a rejection reopens it. **Chosen:** as advised, by date range, so a changed week start cannot open an old week. One person's time changes are serialised.
- **Question:** what stays if a task is deleted? **Chosen:** the sheet keeps its own copy of the entries, without titles; titles are looked up for readers who may open the task.
- **Question:** who approves? **Advice:** the reporting line. **Chosen:** as advised; where it reaches nobody who can sign in (no People module, no linked login), the owner.

## Tasks: webhooks

- **Chosen:** task created, updated and commented are offered to subscribers, with ids only. Titles stay behind the API, which checks access.

## Tasks: replies and reactions

- **Chosen:** one level of replies (a reply to a reply joins the thread); removing a comment leaves its replies standing, so nobody deletes another person's words. Reactions are a fixed set of named icons; guests cannot react.

## Tasks: project reports

- **Chosen:** figures are derived from status history on request, count only tasks the reader may open, and leave out archived ones. Days are UTC. Tasks older than the history are treated as not started until completed.

## Tasks: project status updates

- **Chosen:** managers post (in an open project that is every member, as for its other settings); updates are never edited; the latest one is the project's health.

## Tasks: previews and shortcuts

- **Chosen:** previews only for raster images, PDF and plain text; SVG and HTML are never rendered. The web app has no test runner, so the rules (what may preview, which key does what) live in contracts and are tested with the API unit tests; the screens were checked in a browser.

## Tasks: query language

- **Chosen:** a small fixed grammar parsed into Drizzle conditions, ANDed with what the reader may see; unknown fields are an error rather than ignored. It is a `q` parameter of the task list, so exports and saved views can use it.

## Tasks: JSON import and export

- **Chosen:** the same import endpoint and queue as CSV, telling them apart by the leading bracket; JSON items are turned into CSV rows so both are checked by one rule.

## Payroll: weekly wages and commission (ADR 0136, 0134)

- Weekly wages are money on account, recovered by the month's run; runs stay monthly.
- Commission is calculated from Retail through its exported service, never from its tables.
## Tasks: which day is "today"

- **Chosen:** the tenant's calendar date (`TenantClock`), written as UTC midnight like a stored task date. Used for overdue filters, reports, overdue rules and repeats. The flow chart's daily buckets stay UTC.

## Tasks: backlog rank

- **Question:** reuse a card's board position, or a separate rank? Positions are per status column, so they cannot order a backlog.
- **Chosen:** `tasks.backlog_rank`, fed by a sequence so new tasks join the bottom; a move takes the midpoint and respaces the project when precision runs out.

## Tasks: portfolios

- **Chosen:** owners and admins manage them; everyone who has the module reads them, but only projects and tasks the reader may see are listed or counted.

## Tasks: baselines and critical path

- **Chosen:** a baseline is a stored snapshot of dates; the critical path is computed on request from "blocks" links and task lengths, ignoring calendars and non-working days. Circles are reported and left out.

## Tasks: workload

- **Chosen:** computed on request from open estimates, spread from today over each person's working days and split between assignees. Leave is asked through its exported calendar service; without Leave the weekly days off come from configuration. Owners and admins only, since it reflects people's leave.

## Tasks: formatted descriptions

- **Question:** store HTML from the Documents editor, or Markdown?
- **Chosen:** Markdown in the existing column, so CSV, JSON, search and mobile keep working; a small parser in contracts, drawn as elements, so no HTML is ever injected and only http, https and mailto links are live.

## Tasks: documents on tasks

- **Chosen:** reuse the Documents module as the wiki; a task stores page ids only and asks Documents for titles, showing them to readers who have that module. Notes are not linked.

## Tasks: duplicates and suggestions without a model

- **Question:** wait for a language model key, or work from the data?
- **Chosen:** trigram likeness of titles within the project, over tasks the reader may see; a suggestion needs two related tasks to agree. No text leaves the server. Labelled as rule based.

## Tasks: risk flags

- **Chosen:** fixed, explainable signs computed with the project report instead of a predicted date; each row says why it is listed.

## Tasks: order of the remaining work, and review fixes

- **Question:** what to build next, and were shipped reports safe?
- **Advice:** fix a hidden-blocker leak in the risk report, the silent cap in the critical path, leave outside the shown weeks and punctuation in bare links; then goals, scheduled exports, dashboard widgets, request triage and forms, service levels, provisioning, repository webhooks, retention. Leave rows needing outside accounts open.
- **Chosen:** as advised.
- **Why:** each point matched the code when checked.

## Tasks: goals and key results

- **Question:** a separate goals module, or the existing goal task type?
- **Advice:** add key results to goal tasks, not a second goals entity.
- **Chosen:** as advised; progress is the average of the key results.
- **Why:** goals already have owners, dates, access rules and a roadmap.

## Payroll: one clock for "changed since prepared"

- **Question:** a payroll test failed twice with a conflict after merging main; is it the test or the code?
- **Advice:** not asked; the printed times settled it.
- **Chosen:** approval, lock and cancellation times that are compared with a run's prepared time are now written by the database.
- **Why:** preparation used the database clock and these used the app server's, so a few milliseconds of difference refused a valid approval.

## Tasks: scheduled exports

- **Question:** how should a scheduled export be kept and delivered?
- **Advice:** keep a run record with the storage key and owner (queue jobs expire after a day), build it with the owner's current access, check access again on download, send a link.
- **Chosen:** as advised; the hourly recurrence worker does it; the last ten files of each schedule are kept and older ones removed.
- **Why:** reuses the existing worker schedule, and files cannot pile up without limit.

## Tasks: dashboard widgets

- **Question:** a new dashboard builder, or widgets on the existing dashboard?
- **Advice:** find the existing dashboard and add task widgets to it.
- **Chosen:** as advised; a person picks panels and project, remembered on the device and saved by name through saved views.
- **Why:** the company already chooses its widgets there, and saved views already stores personal choices.

## Tasks: request queue

- **Question:** reuse Helpdesk tickets, or a queue of its own?
- **Advice:** reuse Helpdesk queue code if it is exported; keep requests in their own table and create a task only on acceptance, through the task service.
- **Chosen:** own table; Helpdesk tickets are tied to employees and export nothing.
- **Why:** a request is not yet work, so it takes no task number and shows on no board until accepted.

## Tasks: public request forms

- **Question:** how should an unauthenticated form be limited?
- **Advice:** follow an existing public route: hashed token, per-route rate limit, size caps, no attachments, the same 404 for unknown, disabled and feature-off forms.
- **Chosen:** as advised; also a cap on undecided public requests per form, the link shown once, and no email to the sender.
- **Why:** the route can only read one form and add to one queue; mailing an unverified address would let a stranger send mail through the workspace.
- **Note:** a form in a private project is offered to every member by name; that is how work reaches a team whose board they cannot see. Rate limits need the throttler guard on the controller; the decorator alone did nothing, so the store webhook got the guard too.

## Tasks: request targets

- **Question:** where targets live, and working or elapsed hours?
- **Advice:** fix the due times on the request when it arrives, one to decide and one to finish; check them in the existing rule sweep; one row per breach as the notice id; tell managers when a request arrives.
- **Chosen:** as advised, with elapsed hours.
- **Why:** there is no working calendar for projects, and elapsed hours are predictable.

## Tasks: provisioning from an identity provider

- **Question:** how may one company's directory change people who may belong to several?
- **Advice:** its own token table; change only this company's membership; invite, never create with access; keep the last owner; managed groups; read bodies leniently.
- **Chosen:** as advised (ADR 0138). Administrators are removed like anyone else, so a leaver never keeps access. Deactivating keeps group places so that reactivating restores them; deleting removes them.
- **Why:** access already depends on membership, and providers do not resend group membership on reactivation.
