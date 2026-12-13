# Marketing Module (`packs/marketing`, prefix `mk_`)

WhatsApp-first marketing and lead management: WhatsApp Cloud API messaging, the Marketing Messages API (MM API, formerly "MM Lite"), WhatsApp usernames and business-scoped user IDs (BSUIDs), all message types, campaigns, a shared inbox, auto-responders and chatbot flows, and full lead management with a Jira-style UI per lead.

> Platform facts below reflect the WhatsApp Business Platform as of December 2026. Meta changes the platform often: re-check the WhatsApp Business Platform changelog, the Marketing Messages API changelog and the BSUID guide before each Graph API upgrade (see §13).

---

## 1. Scope

| Area | Capabilities | Tier / entitlement |
|---|---|---|
| WhatsApp connection | Embedded Signup onboarding per tenant, multiple phone numbers per tenant, business profile, display name status, quality rating, messaging limits, webhooks | `marketing.whatsapp` (MVP) |
| Identity | contacts keyed by **BSUID**, optional phone number, **username**, parent BSUID, identity change handling, phone-number request | MVP |
| Business usernames | reserve, approve, delete, suggestions, status webhooks | MVP |
| Messaging | all message types (§5): text, media, location, contacts, reactions, interactive (buttons, lists, CTA URL, flows, location request, contact-info request), templates (incl. carousel, coupon, limited-time offer, catalog) | MVP |
| Templates | create, edit, sync, categories, quality and status webhooks, variable mapping to lead fields, preview | MVP |
| Marketing sends | **MM API** (`/marketing_messages`) for all marketing templates: TTL, max price, creative optimisation flags, benchmarks | `marketing.mmapi` (Growth) |
| Campaigns | segments, schedules, throttling, quiet hours, frequency caps, A/B variants, cost estimates, analytics | `marketing.campaigns` (Growth) |
| Inbox | shared team inbox, assignment, customer-service-window timer, canned replies, notes, typing indicator, read receipts | MVP |
| Auto-respond | keyword/payload rules, business hours, away messages, opt-out keywords, chatbot flow builder, WhatsApp Flows forms, human hand-off, optional AI agent via port | `marketing.automation` (Growth) |
| Leads | Jira-like lead records with keys (`LEAD-123`), pipelines as workflows, Kanban boards, list views, per-lead detail page, activity, tasks, scoring, assignment, dedupe/merge, conversion | `marketing.leads` (MVP), `marketing.leads.count` limit |
| Other channels | email via MailPort, SMS via MessagingPort (same campaign engine) | Business |
| Reports | funnel, conversion, velocity, source ROI, agent performance, campaign cost and ROI | Growth |

Meters: `marketing.contacts` (count), `marketing.messages.monthly` (sum, for plan limits and cost display).

---

## 2. Architecture decisions

| ID | Decision | Choice | Why |
|---|---|---|---|
| MK-01 | Integration model | Direct **WhatsApp Cloud API** on Meta's Graph API, behind `WhatsAppPort`; the platform acts as a Tech Provider and tenants connect their own WhatsApp Business Accounts (WABAs) through **Embedded Signup** | Tenants own their numbers, quality and billing with Meta; no intermediary lock-in |
| MK-02 | API version | One pinned version in config `WA_GRAPH_VERSION` (initially **v27.0**); every call uses it; upgrades are tasks with contract tests | Graph API versions expire about two years after release; pinning keeps behaviour stable |
| MK-03 | Marketing route | All **marketing-category templates go to `/marketing_messages` (MM API)**; utility, authentication and service messages go to `/messages`; the router decides by template category | MM API is GA and adds TTL, max price and optimisation; Meta sunsets marketing messages on Cloud API on 13 Oct 2027, so routing all marketing there now avoids a forced migration |
| MK-04 | Inbound | One app-level webhook endpoint; events routed to tenants by `phone_number_id` → `mk_wa_numbers.tenant_id`; MM API is send-only, so all inbound and statuses come through this webhook | Single verified endpoint, simple routing |
| MK-05 | User identity | **BSUID (`user_id`) is the primary contact key**; phone (`wa_id`) is optional data; usernames are display data | Users who adopt usernames may not expose phone numbers; BSUIDs are always present in messages webhooks |
| MK-06 | Identity changes | Handle `system` messages (`user_changed_user_id`, `user_changed_number`) by linking `previous_user_id` → new BSUID in an identity history table | Keeps one contact and one lead across changes |
| MK-07 | Webhook reliability | Verify `X-Hub-Signature-256` with the app secret, store raw payload in `webhook_inbox` (dedupe by message/status id), respond 200 fast, process asynchronously per contact in order | Meta retries and may duplicate; processing must be idempotent |
| MK-08 | Status ordering | Message status is a monotonic state (`accepted < sent < delivered < read`; `failed` terminal) — lower states arriving later are ignored | Status webhooks can arrive out of order |
| MK-09 | Media | Inbound media downloaded immediately to `StoragePort` (media URLs are short-lived) and scanned; outbound media uploaded once and reused by media id with expiry tracking | Durable copies, fewer uploads |
| MK-10 | Sending | All sends via `marketing.send` queue with idempotency key; per-number token bucket sized to throughput; pair-rate and global rate-limit errors back off; campaign batches never block 1:1 replies (separate priority queues) | Throughput limits per number; inbox replies stay fast |
| MK-11 | Templates | Templates are owned by Meta; local `mk_templates` mirrors them, synced by API + `message_template_status_update`, `template_category_update` and quality webhooks; sends use the approved version only | Single source of truth at Meta; fast local reads |
| MK-12 | Lead management | Leads reuse the generic **workflow engine, rank ordering and query language** moved from the Tasks pack into `libs/kit` (`workflow`, `rank`, `query-lang`) — Marketing does not import the Tasks pack | Jira-like behaviour without cross-pack coupling |
| MK-13 | Consent | Opt-in is required before marketing sends; consent records live in the compliance feature with source and proof; opt-out keywords and Meta's marketing opt-out signals stop marketing immediately | Policy compliance and privacy law |
| MK-14 | Costs | Message prices are data (dated rate cards per market and category in a rule pack); every outbound message stores category, pricing model, billable flag and estimated cost in minor units; MM API max-price bids are `Money` | Pricing changes often; money rules apply |
| MK-15 | Windows | Customer-service window (24 h from last user message) and free-entry-point window (72 h after ad/CTA entry) tracked per contact per number; the composer only allows non-template messages inside an open window | Prevents send errors and surprise charges |
| MK-16 | Automation safety | Rules and flows run as a system actor with loop guard (max 5 automated replies per contact per 10 min, configurable), per-tenant rate limit, budget cap for paid service messages, and outbound HTTP through the egress-safe client | Avoids reply storms and runaway cost |
| MK-17 | AI agent (optional) | `AiAgentPort` with `none` default and pluggable drivers; responses must pass the same guardrails and are labelled in the inbox | Optional, replaceable, auditable |
| MK-18 | Secrets | WABA access tokens stored encrypted via `CryptoPort`, rotated; app secret and verify token in `SecretsPort` | Tokens are high-value credentials |
| MK-19 | Multi-number | A tenant may connect several numbers and WABAs; a contact's BSUID is scoped to the business portfolio, so contacts are unique per (tenant, portfolio, BSUID) | Matches BSUID scoping rules |
| MK-20 | Reporting | Message events written to an append-only `mk_message_events` table; daily rollups for dashboards; analytics from Meta insights endpoints pulled nightly | Fast dashboards, reconcilable numbers |

---

## 3. Components

```text
packs/marketing/src/
  api/            controllers: numbers, usernames, contacts, templates, messages, inbox, campaigns,
                  segments, automations, flows, leads, pipelines, boards, reports, webhooks
  application/    use cases (send message, run campaign, handle inbound, apply rule, move lead, merge contacts …)
  domain/         pure rules: window calculation, status monotonicity, router (category → endpoint),
                  segment evaluation, rule matching, flow interpreter, lead scoring, dedupe keys, cost estimate
  infra/          repositories (Drizzle), WhatsAppPort usage, media storage
  jobs/           inbound-processor, status-processor, campaign-dispatcher, sender, template-sync,
                  media-fetcher, insights-sync, window-expiry, lead-sla, rollups
libs/adapters/whatsapp/
  port.ts         WhatsAppPort
  drivers/cloud-api.adapter.ts    Graph API (pinned version)
  drivers/fake.adapter.ts         in-memory Meta for tests (webhooks, statuses, errors)
  contract.spec.ts
libs/kit/workflow · rank · query-lang      shared with Tasks
```

**`WhatsAppPort` (main methods)**

```ts
sendMessage(numberId, recipient: Recipient, payload: MessagePayload, opts?: { idempotencyKey; bizOpaque? }): SendResult
sendMarketing(numberId, recipient, template: TemplatePayload, opts?: { ttlSec?; idempotencyKey }): SendResult   // /marketing_messages
markRead(numberId, messageId, opts?: { typingIndicator?: boolean })
uploadMedia(numberId, file) / getMediaUrl(mediaId) / downloadMedia(url) / deleteMedia(mediaId)
listTemplates(wabaId, cursor?) / createTemplate(wabaId, def) / editTemplate(id, def) / deleteTemplate(wabaId, name, id?)
getBusinessProfile(numberId) / updateBusinessProfile(numberId, profile)
reserveUsername(numberId, username, transfer?: 'none'|'force_transfer') / getUsername / deleteUsername / usernameSuggestions
contactBookHas(numberId, bsuid) / contactBookDelete(numberId, bsuid)
getNumber(numberId) (quality, limits, name status) / registerNumber / subscribeApp(wabaId)
insights(wabaId, range, metrics)
type Recipient = { phone: string } | { bsuid: string }      // phone → `to`, bsuid → `recipient`
```

---

## 4. Identity: BSUIDs and usernames

**How Meta identifies users now**
- Every messages webhook carries the user's BSUID (`contacts[].user_id`, `messages[].from_user_id`); the phone (`wa_id`, `from`) may be omitted; `contacts[].profile.username` appears only when the user has a username.
- Status webhooks carry `statuses[].recipient_user_id` for sent/delivered/read; `recipient_id` (phone) may be omitted; the `contacts` block is omitted for failed statuses.
- BSUID format: two-letter country code, a period, then up to 128 alphanumerics (e.g. `US.13491208655302741918`); parent BSUIDs add `ENT` (e.g. `US.ENT.118…`). Store the whole value as opaque text (`varchar(160)`).
- BSUIDs are scoped to a business portfolio and are regenerated when the user changes phone number.
- Identity changes arrive as `messages[].type = system` with `system.type` = `user_changed_user_id` or `user_changed_number`, plus `system.user_id` and `system.previous_user_id`.
- Sending to a BSUID: set `recipient` and omit `to` (if both are sent, `to` wins). One-tap, zero-tap and copy-code authentication templates need a phone number and fail with error **131062** for BSUID recipients.
- Phone numbers are shared in webhooks only when there was a message/call with that number in the last 30 days (per business number) or the user is in the business's contact book. To ask for a number, use a `REQUEST_CONTACT_INFO` template button or an interactive `request_contact_info` message; the reply arrives as a contacts webhook with `origin`.

**Data model**

```text
mk_contacts(id, portfolio_ref, bsuid varchar(160) NOT NULL, parent_bsuid NULL, phone_e164 NULL (encrypted + blind index),
            username NULL, profile_name, email NULL, locale, timezone, country_hint,
            opt_in_status enum(unknown|opted_in|opted_out), marketing_blocked_at NULL, tags text[], custom jsonb,
            first_seen_at, last_inbound_at, last_outbound_at, + audit cols,
            UNIQUE(portfolio_ref, bsuid))
mk_contact_identities(id, contact_id, kind enum(bsuid|parent_bsuid|phone|username|email), value, valid_from, valid_to, source)
mk_contact_merges(id, survivor_id, merged_id, reason, merged_by, at)
```

Rules: lookups by BSUID first, then phone, then email; a `user_changed_user_id` system event closes the old identity row and opens the new one on the same contact; when two contacts are proven the same (same phone after sharing, or manual), merge into the older one and move messages, leads and consent.

**Business usernames** (per phone number): `POST /{phone_number_id}/username` (`username`, optional `transfer_action: none|force_transfer`), `GET`, `DELETE`, `GET …/username_suggestions`; statuses `reserved | approved | deleted`; `business_username_updates` webhook (with `context: revoked`). Format checks before calling: 3–35 chars; letters, digits, `.` and `_`; at least one letter; no leading/trailing or double periods; not starting with `www.` or ending in a domain suffix; case-insensitive comparison. UI: username settings page with availability check and suggestions; errors mapped to messages (`147001` unavailable, `147002` messaging limit too low, `147003/147004` linked Page/Instagram missing, `147005` transfer required).

---

## 5. Message types

| Type | Direction | Notes |
|---|---|---|
| `text` | in/out | URL preview flag; ≤ 4,096 chars |
| `image`, `video`, `audio` (incl. voice), `document`, `sticker` | in/out | inbound media fetched to storage; outbound by media id or link |
| `location` | in/out | lat, lng, name, address |
| `contacts` | in/out | vCard-like structure; inbound may be a phone-number share |
| `reaction` | in/out | emoji on a message id; reactions are free |
| `interactive.button` | out | up to 3 reply buttons; reply arrives as `interactive.button_reply` |
| `interactive.list` | out | sections and rows; reply as `list_reply` |
| `interactive.cta_url` | out | one URL button |
| `interactive.flow` | out | WhatsApp Flows (forms/screens); response `nfm_reply` |
| `interactive.location_request_message` | out | asks user to share location |
| `interactive.request_contact_info` | out | asks user to share phone number |
| catalog `product` / `product_list` | out | needs a connected catalog |
| `template` | out | only type allowed outside the customer-service window; components header (text/media/location), body with variables, footer, buttons (quick reply, URL, phone, copy code, flow, `REQUEST_CONTACT_INFO`); carousel, limited-time offer, coupon, catalog variants |
| `order`, `button` (template quick-reply), `system`, `unsupported`, `errors` | in | handled by inbound processor |
| read receipt + typing indicator | out | `markRead` with optional typing indicator while an agent or bot composes |

All payloads are built by typed builders in `domain/messages` and validated with Zod before sending.

---

## 6. Sending pipeline

```text
compose (agent / rule / flow / campaign)
  → policy checks: opt-in (marketing), window open (non-template), template approved + category,
                   recipient type supported (BSUID vs phone), frequency cap, quiet hours, budget
  → router: category = marketing → sendMarketing (/marketing_messages, optional TTL)
            otherwise           → sendMessage (/messages)
  → enqueue on per-number priority queue (inbox > automation > campaign) with idempotency key
  → token bucket per number → Graph API call → store wamid + pricing info → outbox event `mk.message.sent`
errors → classify: retryable (rate limits, 5xx) → backoff; permanent (invalid recipient, template paused,
         131062 BSUID unsupported, 131063 marketing disabled on Cloud API, user opted out of marketing)
         → mark failed with reason, surface in UI
```

Notes:
- MM API takes the same template payload; responses and status webhooks mark the pricing category (e.g. `marketing_lite`) — store it.
- TTL for marketing templates is only available on MM API; expose TTL per campaign.
- When a tenant enables "disable marketing on Cloud API", `/messages` rejects marketing templates (131063) and MM fallback is blocked — the router never sends marketing via `/messages`, so this setting is safe to enable.
- Error codes listed here must be verified against Meta's current error reference during each version upgrade; the classifier is data-driven (`mk_error_map`).

---

## 7. Windows, pricing and costs

- **Customer-service window (CSW)**: 24 h from the user's last message, per (contact, business number). Non-template messages only inside it.
- **Free-entry-point window (FEP)**: opened when a user arrives from a click-to-WhatsApp ad or Page CTA and the business replies in time; messages inside it are free. Duration comes from the rate-card rule pack (Meta has changed it before).
- **Pricing model** (data, dated): per delivered message by category (`marketing`, `utility`, `authentication`, `service`) and market; volume tiers for utility/authentication; since 1 Oct 2026 Meta charges for service messages and for utility templates inside the CSW, with a monthly free allowance of service messages per business number. All these are parameters in `rules/presets/whatsapp-pricing` so a change is a data update.
- Each outbound message stores: `category`, `pricing_model`, `billable`, `estimated_cost` (minor units + currency), `window` (`csw|fep|none`). Campaign estimates = Σ recipients × rate by market and category; dashboards show spend vs budget; MM API `max price` per template/country stored as `Money` with country multiplier overrides.
- Money rules (PLAN.md §7) apply: integer minor units, explicit rounding, `allocate()` for splitting costs across campaigns/leads.

---

## 8. Campaigns

```text
mk_segments(id, name, definition jsonb (query-lang AST over contacts/leads), cached_count, refreshed_at)
mk_campaigns(id, name, channel enum(whatsapp|email|sms), number_id, template_ref, variant_strategy enum(none|ab|multi),
             segment_id, schedule jsonb {at|recurring|trigger}, quiet_hours jsonb, frequency_cap jsonb, ttl_sec NULL,
             max_price jsonb NULL, budget bigint NULL, currency, status enum(draft|scheduled|running|paused|completed|cancelled),
             created_by, approved_by NULL, + audit)
mk_campaign_variants(id, campaign_id, template_ref, weight_bp, params_map jsonb)
mk_campaign_recipients(campaign_id, contact_id, variant_id, status enum(queued|skipped|sent|delivered|read|clicked|replied|failed|converted),
                       skip_reason, wamid, cost_minor, sent_at, PK(campaign_id, contact_id))
```

Behaviour: snapshot the segment at start (recipients table), skip if no opt-in / opted out / frequency cap / invalid template / quiet hours (reschedule), split variants by weight with deterministic hashing, dispatch in batches respecting throughput and messaging limits, pause/resume/cancel, optional approval before send (maker-checker), conversion attribution window (lead converted or order created within N days of a click/reply). Metrics: sent, delivered, read, clicked (URL buttons via tracked links), replied, opted out, converted, cost, cost per conversion, ROI.

---

## 9. Inbox and auto-respond

**Inbox**: conversations per (contact, number); states `open | pending | snoozed | closed`; assignment (manual, round-robin, by team, by lead owner); CSW countdown; canned replies with variables; internal notes; mentions; typing indicator; read receipts; attachments; SLA (first response, resolution) on business calendars from `libs/time`; label "bot" vs "agent" messages.

**Auto-responder rules** (`mk_auto_rules`)

| Trigger | Conditions | Actions |
|---|---|---|
| inbound message, first message ever, button/list reply payload, keyword (exact, contains, regex with timeout), outside business hours, no agent reply in N min, opt-out keyword (`STOP`, `UNSUBSCRIBE`, localised list), referral (ad id/source) | contact fields, tags, lead stage, window state, number, time, locale | send message/template, start flow, set tags/fields, opt-out/opt-in, create/update lead, move lead stage, assign agent/team, add note, notify, call webhook (egress-safe), hand off to human, stop processing |

Order: rules evaluated by priority; first `stop` ends evaluation. Opt-out rules always evaluated first.

**Flow builder** (`mk_flows`, versioned JSON graph): nodes `message`, `question` (expects text/button/list/media with validation and retries), `condition`, `set field`, `lead action`, `assign`, `wait` (duration or until reply), `webhook`, `whatsapp-flow` (send a WhatsApp Flow form and map `nfm_reply` to fields), `ai-reply` (optional `AiAgentPort`), `handoff`, `end`. Interpreter state per contact in `mk_flow_sessions` with timeout; published versions immutable; draft testing with the fake adapter; loop guard and budget (MK-16).

---

## 10. Lead management (Jira-like)

Leads behave like issues: unique keys, configurable workflows, boards, a query language, and a rich per-lead page.

### 10.1 Model

```text
mk_pipelines(id, key varchar(10) UNIQUE e.g. 'LEAD', name, workflow_id, default_owner_rule, lead_counter bigint default 0, is_default)
mk_lead_workflows / mk_lead_statuses(category todo|in_progress|won|lost) / mk_lead_transitions (conditions, validators, post-functions)   -- via libs/kit/workflow
mk_leads(id, pipeline_id, number bigint, key text UNIQUE ('LEAD-123'), title, contact_id, company_name, owner_member_id,
         status_id, priority enum(lowest|low|medium|high|highest), source enum(whatsapp_inbound|ctwa_ad|campaign|form|import|api|manual|referral),
         source_ref jsonb (ad id, campaign id, referral payload), value bigint NULL, currency, probability_bp int,
         expected_close date, score int, rank text COLLATE "C", tags text[], custom jsonb,
         won_at, lost_at, lost_reason, converted_ref NULL, last_activity_at, sla_due_at NULL, search_vector tsvector, + audit, deleted_at)
mk_lead_history(id, lead_id, actor_id, at, field, old jsonb, new jsonb, change_group)                 -- append-only
mk_lead_comments(id, lead_id, author_id, body jsonb, parent_id, edited_at)
mk_lead_tasks(id, lead_id, title, assignee_id, due_at, done_at, kind enum(call|meeting|follow_up|todo))
mk_lead_links(id, source_id, target_id, kind enum(duplicate|related|parent))
mk_lead_watchers(lead_id, member_id)
mk_lead_attachments(id, lead_id, file_id, name, size, uploaded_by)
mk_lead_custom_fields(id, pipeline_id NULL, key, name, type, options jsonb, required bool)
mk_lead_views(id, owner_id, name, query text, layout enum(board|list|table), columns jsonb, shared_with jsonb)
mk_score_rules(id, pipeline_id, condition jsonb, points int, decay jsonb)
mk_assignment_rules(id, pipeline_id, strategy enum(round_robin|load_balanced|territory|owner_of_contact), params jsonb, priority)
```

Rules: lead numbers via row-locked counter; key stored and kept in key history if the pipeline key changes; rank by fractional strings; history row per changed field; `won/lost` set by status category; value is `Money` (minor units); one open lead per (contact, pipeline) unless the pipeline allows multiples.

### 10.2 Per-lead page (Jira-style)

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ LEAD-123  ✎ Title of the lead                       [Status ▾ In progress] [⋯ actions]  │
│ Pipeline · Source badge · Created 3d ago · Watchers (3) · Share                           │
├───────────────────────────────────────────────┬──────────────────────────────────────────┤
│ Tabs: Conversation | Activity | Tasks | Files │ Details panel                            │
│  ▸ Conversation: full WhatsApp thread with    │  Owner · Priority · Value · Probability  │
│    composer (window-aware), templates,        │  Expected close · Score · Tags           │
│    quick replies, flows, media                │  Contact: name, @username, phone (masked)│
│  ▸ Activity: comments (mentions), history     │  Consent status · Window timer (CSW/FEP)  │
│    (field changes), status changes, messages  │  Custom fields                            │
│  ▸ Tasks: sub-tasks/checklist with due dates  │  Linked leads · Campaign touches          │
│  ▸ Files: attachments and received media      │  SLA · Time in status                    │
└───────────────────────────────────────────────┴──────────────────────────────────────────┘
```

Keyboard shortcuts (`c` comment, `a` assign, `s` status, `m` move pipeline), inline editing, optimistic updates with rollback, transition dialog when validators require fields (e.g. lost reason), merge/duplicate dialog, convert dialog (emits `mk.lead.converted` for CRM/Commerce/Accounting).

### 10.3 Boards, lists and search

- Kanban board per pipeline: columns = statuses, WIP limits, swimlanes (owner, priority, source), drag to transition + rank, quick filters, card fields configurable.
- List/table views with saved views, bulk actions (assign, move, tag, message via template, export).
- Query language shared with Tasks: e.g. `pipeline = LEAD AND status in ("Qualified","Proposal") AND owner = currentUser() AND value > 50000 ORDER BY rank`; parsed to AST → Drizzle, whitelisted fields, limits.

### 10.4 Lead automation

Assignment on create; scoring (rules + decay; e.g. +10 replied, +20 clicked CTA, −5 per 7 days idle); SLA for first contact; stale-lead reminders; auto-create lead from inbound WhatsApp (first message or click-to-WhatsApp referral), WhatsApp Flow form submission, web form or import; dedupe by BSUID → phone → email before create.

### 10.5 Lead formulas

```text
Conversion rate (period)  = won / (won + lost)
Funnel step rate          = leads reaching status k / leads reaching status k−1
Velocity                  = Σ(value × probability) / average days to close
Weighted pipeline         = Σ value × probability_bp / 10000         (Money, round once)
Time in status            = Σ intervals from history per status
Source ROI                = (won value from source − campaign cost of source) / campaign cost of source
Response time             = first agent/bot reply − first inbound message (business minutes optional)
```

---

## 11. Data model (other tables)

```text
mk_wa_accounts(id, waba_id, portfolio_ref, name, currency, timezone, status, token_enc, token_key_version, token_expires_at, connected_by, connected_at)
mk_wa_numbers(id, account_id, phone_number_id UNIQUE, display_phone, verified_name, name_status, quality_rating, messaging_limit_tier,
              throughput_mps, username, username_status, business_profile jsonb, mm_api_status, marketing_on_cloud_disabled bool, status)
mk_templates(id, account_id, meta_id, name, language, category enum(marketing|utility|authentication), status, quality, components jsonb,
             param_map jsonb, version int, rejected_reason, last_synced_at, UNIQUE(account_id, name, language))
mk_conversations(id, contact_id, number_id, state, assignee_id, team_id, csw_expires_at, fep_expires_at, last_message_at, lead_id NULL)
mk_messages(id, conversation_id, direction enum(in|out), wamid UNIQUE, type, payload jsonb, template_id NULL, sender_kind enum(contact|agent|bot|campaign|system),
            sender_ref, status enum(accepted|sent|delivered|read|failed|received), error_code, error_detail, category, pricing_model,
            billable bool, cost_minor bigint NULL, currency, window enum(csw|fep|none), media_file_id NULL, sent_at, delivered_at, read_at, + audit)
mk_message_events(id, message_id, kind, at, data jsonb)                                   -- append-only
mk_media(id, wa_media_id, direction, file_id, mime, sha256, expires_at)
mk_auto_rules(id, number_id NULL, name, priority, trigger jsonb, conditions jsonb, actions jsonb, enabled, stop bool, version)
mk_flows(id, name, version, status enum(draft|published|retired), graph jsonb, published_at)
mk_flow_sessions(id, flow_id, flow_version, contact_id, node_id, vars jsonb, expires_at, status)
mk_canned_replies(id, team_id NULL, shortcut, body, variables)
mk_error_map(code, category enum(retryable|permanent|policy), message_key, action)       -- seeded, updatable data
mk_rollups_daily(date, number_id, campaign_id NULL, metric, value bigint)
```

---

## 12. Events, permissions, privacy

**Emits**: `mk.contact.created|merged|opted_in|opted_out`, `mk.message.received|sent|delivered|read|failed`, `mk.lead.created|transitioned|assigned|won|lost|converted`, `mk.campaign.started|completed`.
**Listens**: `crm.customer.created` (link contact), `commerce.order.created` (attribution), `hr.employee.separated` (reassign owned leads), `task.issue.*` (optional follow-up tasks).

**Permissions**: `marketing.number.manage`, `marketing.username.manage`, `marketing.template.read|write`, `marketing.inbox.read|reply|assign`, `marketing.campaign.read|write|approve|send`, `marketing.automation.manage`, `marketing.flow.manage`, `marketing.contact.read|write|export|merge`, `marketing.lead.read|create|edit|transition|delete|assign`, `marketing.pipeline.manage`, `marketing.report.read`, `marketing.admin`. Roles: Marketing Admin, Campaign Manager, Sales Manager, Sales Agent (own and team leads), Support Agent (inbox), Viewer.

**Privacy**: PII declared (`mk_contacts` phone, username, email, profile name; message bodies and media as `user_content`); phone encrypted with blind index; consent proof stored (source, text shown, time, channel); DSR export includes messages and leads; erasure anonymises contact and message bodies, keeps aggregate metrics; retention defaults: messages 24 months, media 12 months, flow sessions 30 days (configurable).

---

## 13. Graph API version management

- `WA_GRAPH_VERSION` env (default `v27.0`); `WhatsAppPort` builds every URL from it.
- Upgrade task each release cycle: read the WhatsApp and Marketing Messages changelogs, update the fake adapter and contract tests, run the contract suite against a sandbox WABA, bump the version in staging, monitor error rates, then production.
- Alert 90 days before the pinned version's announced expiry.
- Webhook payload parsers are tolerant: unknown fields ignored, optional fields (`wa_id`, `from`, `recipient_id`, `username`) may be missing.

---

## 14. Tests

- Contract suite for `WhatsAppPort` against the fake adapter (and a sandbox in a nightly job): every message type, templates, MM API sends with TTL, BSUID recipient, 131062 path, username endpoints, media up/down, rate-limit errors.
- Golden webhook fixtures: inbound per type, with and without phone/username, parent BSUID, identity-change system messages, statuses out of order, failed status without contacts, referral (ad) payloads, `nfm_reply`.
- Property tests: status monotonicity; idempotent processing (same webhook twice → one message); dedupe/merge never loses messages.
- Flow interpreter tests (every node type, timeouts, loop guard); rule ordering and stop semantics.
- Lead workflow tests: transitions, validators, numbering under concurrency, rank ordering, board moves.
- Cost tests: estimates and stored costs per category/market match rate-card fixtures to the minor unit.
- Load: 1M-recipient campaign dispatch respects throughput; inbox p95 send < 500 ms to queue.
