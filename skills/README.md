# Skills index

Install into the boilerplate (it already points `.claude/skills.json` and `.agents/skills.json` at `../skills`):

```bash
cp -R skills/* <boilerplate>/skills/    # existing boilerplate skills are identical or newer here
```

Origin: **boilerplate** = original boilerplate skill, unchanged · **rewritten** = saas-starter skill rewritten for this repo · **adapted** = saas-starter skill with paths/commands remapped, domain content kept.

## Scaffolding and workflow

| Skill | Origin | Use when |
|---|---|---|
| [`code-generation`](code-generation/SKILL.md) | boilerplate | Mandatory entry-point workflow whenever the user asks to add a model, table, CRUD API, UI page, module, cron job, k6 test, or Grafana dashboard. Enforces template... |
| [`architect`](architect/SKILL.md) | boilerplate | Technical design authority ensuring scalable, maintainable, and logically sound system architecture. |
| [`feature`](feature/SKILL.md) | boilerplate | The standard engineering process for implementing a new feature in this boilerplate. |
| [`crud-module`](crud-module/SKILL.md) | boilerplate | Generate tenant-scoped NestJS CRUD endpoints and matching web UI pages for a model in this boilerplate. |
| [`nestjs-module`](nestjs-module/SKILL.md) | boilerplate |  |
| [`frontend-module`](frontend-module/SKILL.md) | boilerplate |  |
| [`add-pack`](add-pack/SKILL.md) | rewritten | Use to scaffold a business module (crm, accounting, hrms, payroll, ...) on top of nestjs-module: feature key, permissions, migrations, events, PII metadata, web module. |
| [`add-feature`](add-feature/SKILL.md) | rewritten | Use to add a platform capability to `apps/api/src/core/` (numbering, audit, events/outbox, money, adapters) that several modules share. |
| [`add-lib`](add-lib/SKILL.md) | rewritten | Use to add a pure shared library (finance math, money, workflow rank/query): framework-free code with property tests. |
| [`add-endpoint`](add-endpoint/SKILL.md) | rewritten | Use to add an API endpoint to a module: DTO validation, guards, permissions, list envelope, OpenAPI. |
| [`add-tenant-table`](add-tenant-table/SKILL.md) | rewritten | Use to add a table to a module's tenant schema: Drizzle entity, SQL migration, audit columns, indexes, PII and money columns. |
| [`add-migration-step`](add-migration-step/SKILL.md) | rewritten | Use to add a tenant-schema migration (additive, expand or contract) or a batched data backfill to a module. |
| [`migrations`](migrations/SKILL.md) | boilerplate |  |
| [`run-migration-safely`](run-migration-safely/SKILL.md) | rewritten | Operator runbook for applying module migrations to all tenant schemas with backup and a staging rehearsal. |

## Engineering practice

| Skill | Origin | Use when |
|---|---|---|
| [`nestjs-engineering`](nestjs-engineering/SKILL.md) | rewritten | Use when implementing any NestJS feature, fix or refactor in this monorepo: inspect first, make the smallest coherent change in the owning module, verify with sized... |
| [`architecture-principles`](architecture-principles/SKILL.md) | rewritten | Use when deciding where a capability lives, how modules depend on each other, or whether to add a core service, an event or a new module. |
| [`nestjs-testing`](nestjs-testing/SKILL.md) | rewritten | Use when writing unit, integration, isolation, adapter-contract, golden or property tests, or overriding providers/guards. |
| [`nestjs-production`](nestjs-production/SKILL.md) | rewritten | Use for configuration, logging, metrics, health checks, rate limiting, OpenAPI, graceful shutdown, images and deployment concerns. |
| [`bug-fix`](bug-fix/SKILL.md) | boilerplate | The standard engineering process for reproducing, fixing, and verifying bugs. |
| [`code-audit`](code-audit/SKILL.md) | rewritten | Use for a read-only review of the repo or one module: types, lint, boundaries, tenant isolation, security, tests, money and statutory rules. Produces one... |
| [`feature-audit`](feature-audit/SKILL.md) | adapted | Use to compare one feature/module at a given branch revision against its task docs and acceptance criteria; sorts findings into implemented, gaps, legacy code, bugs... |
| [`write-adr`](write-adr/SKILL.md) | rewritten | Use when a decision changes a boundary, data ownership, a dependency, a security property or a money rule. |
| [`write-task-pr`](write-task-pr/SKILL.md) | rewritten | Use at the end of every unit of work to make it committable and deployable: acceptance evidence, flag default, migration safety, rollback note. |
| [`git-commit-pr`](git-commit-pr/SKILL.md) | adapted | Use when staging, committing, pushing and opening PRs for a task: deliberate staging, secret scan, Conventional Commits, PR template, CI follow-up. |
| [`commit-workflow`](commit-workflow/SKILL.md) | boilerplate | When and how to commit code after a change has been written and verified in this repo. |
| [`release-core-version`](release-core-version/SKILL.md) | rewritten | Use to cut a release: bump all workspace versions with the release script, tag, and verify. |
| [`product-manager`](product-manager/SKILL.md) | boilerplate | Product authority ensuring domain correctness, user experience, and logical business requirements. |

## Platform

| Skill | Origin | Use when |
|---|---|---|
| [`tenant-data-access`](tenant-data-access/SKILL.md) | boilerplate |  |
| [`feature-flags`](feature-flags/SKILL.md) | boilerplate |  |
| [`add-feature-flag`](add-feature-flag/SKILL.md) | rewritten | Use to gate a module or capability per tenant: feature key, `feature.json`, `@RequireFeature`, web `module.config.ts`. |
| [`add-permission`](add-permission/SKILL.md) | rewritten | Use to add an RBAC permission and wire it to routes and default roles. |
| [`add-env-var`](add-env-var/SKILL.md) | rewritten | Use to add an environment variable through `apps/api/src/core/config` and `.env.example`. |
| [`add-queue-processor`](add-queue-processor/SKILL.md) | rewritten | Use to add a BullMQ processor that runs in the worker (imports, exports, long jobs, retries). |
| [`add-scheduled-job`](add-scheduled-job/SKILL.md) | rewritten | Use to add a cron or repeatable job to a module (accruals, nightly verifiers, reminders). |
| [`cron-jobs`](cron-jobs/SKILL.md) | boilerplate |  |
| [`add-domain-event`](add-domain-event/SKILL.md) | rewritten | Use to add a cross-module domain event (publisher + listener) so modules integrate without importing each other. |
| [`add-adapter`](add-adapter/SKILL.md) | rewritten | Use to put an external system (WhatsApp, e-invoice, bank, email, SMS, storage) behind a port with swappable drivers. |
| [`add-raw-query-exception`](add-raw-query-exception/SKILL.md) | rewritten | Last resort: register a raw-SQL helper (reports, bulk aggregates) with reason, test and reviewer. |
| [`add-audit-event`](add-audit-event/SKILL.md) | adapted | Use to add an audit taxonomy entry and `@Audited()` usage with PII-safe metadata. |
| [`add-pii-field`](add-pii-field/SKILL.md) | adapted | Use when a column holds personal data. |
| [`add-retention-rule`](add-retention-rule/SKILL.md) | adapted | Use to declare retention per table/purpose. |
| [`add-dsr-handler`](add-dsr-handler/SKILL.md) | adapted | Use to implement data-subject export/erasure for a module. |
| [`add-usage-limit`](add-usage-limit/SKILL.md) | adapted | Use to meter a resource and enforce plan limits. |
| [`add-email-template`](add-email-template/SKILL.md) | adapted | Use to add a branded, logic-less email/letter template. |
| [`write-isolation-test`](write-isolation-test/SKILL.md) | rewritten | Use to prove cross-tenant isolation for a table or endpoint beyond the generated specs. |
| [`db-schema-and-query-optimization`](db-schema-and-query-optimization/SKILL.md) | boilerplate | Enforces confirming database schema design and query optimization details before implementation. |
| [`security`](security/SKILL.md) | boilerplate | The standard engineering process for addressing security vulnerabilities and CVEs. |
| [`soc2-compliance-audit`](soc2-compliance-audit/SKILL.md) | boilerplate | SOC 2 security compliance readiness validation for software systems, repositories, APIs, infrastructure, and operational controls. Use when the user asks to validate... |

## UI

| Skill | Origin | Use when |
|---|---|---|
| [`frontend-design`](frontend-design/SKILL.md) | boilerplate | Guidance for distinctive, intentional visual design when building new UI or reshaping an existing one. Helps with aesthetic direction, typography, and making choices... |
| [`add-ui-component`](add-ui-component/SKILL.md) | rewritten | Use to add a reusable UI component to `packages/ui-common` or a page to a web module. |
| [`page-view-table-list`](page-view-table-list/SKILL.md) | boilerplate | Use when designing or refactoring table, list, CRUD, directory, audit-log, or master-data pages. Provides simple, elegant patterns for dense operational views with... |
| [`page-view-kanban`](page-view-kanban/SKILL.md) | boilerplate | Use when designing task, issue, pipeline, workflow, sprint, approval, or CRM board pages. Provides Jira-style kanban and list-view patterns with compact filters,... |
| [`page-view-cards`](page-view-cards/SKILL.md) | boilerplate | Use when designing card-based views such as notes, knowledge snippets, templates, media, saved items, lightweight records, or Google Keep-style boards. Provides... |
| [`page-view-dashboard`](page-view-dashboard/SKILL.md) | boilerplate | Use when designing analytics, overview, home, KPI, reporting, admin summary, or executive dashboard pages. Provides restrained dashboard patterns for metrics, trends,... |
| [`page-view-document-editor`](page-view-document-editor/SKILL.md) | boilerplate | Use when designing internal docs, wiki, Confluence-like spaces, rich-text/markdown editors, knowledge bases, changelogs, policy pages, comments, and revision history. |
| [`page-view-settings`](page-view-settings/SKILL.md) | boilerplate | Use when designing settings, configuration, preferences, project setup, feature flags, roles, integrations, or admin configuration pages. Provides clear settings IA... |
| [`webapp-testing`](webapp-testing/SKILL.md) | boilerplate | Toolkit for interacting with and testing local web applications using Playwright. Supports verifying frontend functionality, debugging UI behavior, capturing browser... |
| [`k6-testing`](k6-testing/SKILL.md) | boilerplate | Generates k6 end-to-end performance and functional tests. Use this skill when asked to add tests for any module using k6, or when building load tests. |
| [`grafana-dashboards`](grafana-dashboards/SKILL.md) | boilerplate | Add or edit provisioned Grafana dashboards (Prometheus metrics + Loki logs) for API modules. Use when asked for a dashboard, observability, metrics UI, or monitoring... |

## Money, accounting, HR and payroll

| Skill | Origin | Use when |
|---|---|---|
| [`handle-money`](handle-money/SKILL.md) | adapted | Use whenever code, SQL, API contracts, UI or tests touch monetary amounts, prices, tax, discounts, proration, payroll pay, FX, balances, invoices or ledgers. Enforces... |
| [`retail-document`](retail-document/SKILL.md) | adapted | Use when adding or changing a retail document that moves money or stock. |
| [`retail-pos-cash`](retail-pos-cash/SKILL.md) | adapted | Use for POS terminals, shifts, cash movements and day-end close. |
| [`add-payment-provider`](add-payment-provider/SKILL.md) | adapted | Use when adding a payment gateway, QR or payment link provider. |
| [`hr-self-service`](hr-self-service/SKILL.md) | adapted | Use when an employee or manager reads or changes their own or their team data. |
| [`hr-approval-request`](hr-approval-request/SKILL.md) | adapted | Use when adding a request that needs approval: leave, regularisation, expense, loan, exit. |
| [`add-leave-policy`](add-leave-policy/SKILL.md) | adapted | Use when adding or changing a leave type, accrual, carry-forward or encashment rule. |
| [`add-attendance-source`](add-attendance-source/SKILL.md) | adapted | Use when adding a punch source: web, mobile, QR, file import or device. |
| [`add-hr-letter`](add-hr-letter/SKILL.md) | adapted | Use when adding an HR letter or certificate generated as PDF. |
| [`post-voucher`](post-voucher/SKILL.md) | adapted | Use whenever any module needs to create accounting entries (sales, purchases, payroll journals, depreciation, asset disposal, FX revaluation). |
| [`add-accounting-profile`](add-accounting-profile/SKILL.md) | adapted | Use to add a chart-of-accounts template, presentation profile (statement layouts) or document rules as data. |
| [`add-financing-instrument`](add-financing-instrument/SKILL.md) | adapted | Use to add or change loans, mortgages, credit lines and deposits (fixed, recurring, security, margin): terms, schedules, accruals, postings and reports via... |
| [`add-tax-type`](add-tax-type/SKILL.md) | adapted | Use to configure a tax, duty, levy, cess or withholding — either as a preset rule-pack entry or through the custom tax builder — including compounding order and... |
| [`add-tax-return-definition`](add-tax-return-definition/SKILL.md) | adapted | Use to define a periodic tax return or register as data (boxes mapped to tax-line queries). |
| [`add-edocument-driver`](add-edocument-driver/SKILL.md) | adapted | Use to add an electronic-invoice driver for clearance, network-exchange or reporting models. |
| [`add-jurisdiction-rule-pack`](add-jurisdiction-rule-pack/SKILL.md) | adapted | Use to add or update a data-only rule pack (tax types, payroll statutory parameters, accounting profile, document rules, filings) for any jurisdiction without code... |
| [`add-salary-component`](add-salary-component/SKILL.md) | adapted | Use to add a payroll earning/deduction/benefit component, including formula, tags, statutory flags, proration and rounding. |
| [`add-statutory-component`](add-statutory-component/SKILL.md) | adapted | Use to configure PF, ESI, PT (incl. custom slabs such as WBPT), LWF, gratuity, bonus, mediclaim, social security, pension, end-of-service or income-tax withholding... |

## CRM, marketing and assets

| Skill | Origin | Use when |
|---|---|---|
| [`add-lead-pipeline`](add-lead-pipeline/SKILL.md) | adapted | Use to add or change lead pipelines, workflows (statuses, transitions, validators, post-functions), custom fields, assignment and scoring rules. |
| [`add-auto-responder`](add-auto-responder/SKILL.md) | adapted | Use to add or change auto-responder rules: triggers, conditions, actions, priority and stop semantics, with loop guard and budget limits. |
| [`add-chatbot-flow`](add-chatbot-flow/SKILL.md) | adapted | Use to build or change conversation flows (nodes, questions, conditions, WhatsApp Flows forms, AI replies, hand-off) and the flow interpreter. |
| [`add-whatsapp-template`](add-whatsapp-template/SKILL.md) | adapted | Use to add or change WhatsApp message templates (marketing, utility, authentication) including components, variables mapped to contact/lead fields, buttons and sync... |
| [`handle-whatsapp-webhook`](handle-whatsapp-webhook/SKILL.md) | adapted | Use when adding or changing processing of WhatsApp webhooks: messages, statuses, system identity changes, templates, account/number updates, username updates. |
| [`whatsapp-cloud-api`](whatsapp-cloud-api/SKILL.md) | adapted | Use when sending WhatsApp messages or calling WhatsApp Business Platform endpoints (messages, marketing messages, media, templates, usernames, contact book, numbers)... |
| [`upgrade-graph-api-version`](upgrade-graph-api-version/SKILL.md) | adapted | Use when moving the WhatsApp integration to a newer Graph API version or reacting to WhatsApp platform changelog entries. |
| [`add-label-template`](add-label-template/SKILL.md) | adapted | Use to create asset tag/label templates and printer drivers (PDF sheets, ZPL thermal, RFID encoding). |

Total: 77 skills (26 boilerplate, 25 rewritten, 26 adapted).
