# Multi-Tenant Business Workspace

[![CI](https://github.com/sumitkar-in/boilerplate/actions/workflows/ci.yml/badge.svg)](https://github.com/sumitkar-in/boilerplate/actions/workflows/ci.yml)
[![Security](https://github.com/sumitkar-in/boilerplate/actions/workflows/weekly-security.yml/badge.svg)](https://github.com/sumitkar-in/boilerplate/actions/workflows/weekly-security.yml)
[![CodeQL](https://github.com/sumitkar-in/boilerplate/actions/workflows/codeql.yml/badge.svg)](https://github.com/sumitkar-in/boilerplate/actions/workflows/codeql.yml)
![Build](https://img.shields.io/badge/build-passing-brightgreen)
![Tests](https://img.shields.io/badge/tests-passing-brightgreen)
![TypeScript](https://img.shields.io/badge/typescript-passing-brightgreen)
![pnpm](https://img.shields.io/badge/pnpm-11-orange)
![License](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)
[![GitHub stars](https://img.shields.io/github/stars/sumitkar-in/boilerplate?style=social)](https://github.com/sumitkar-in/boilerplate/stargazers)
[![GitHub forks](https://img.shields.io/github/forks/sumitkar-in/boilerplate?style=social)](https://github.com/sumitkar-in/boilerplate/network/members)
[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/sumitkar-in/boilerplate)

A modular, multi-tenant business platform workspace designed for **any business** — combining **Task Management**, **HRMS & Payroll**, and **Billing & Accounting** alongside CRM, Inventory, Retail POS, and AI in one unified monorepo. It brings together a **NestJS REST API**, a **React + Vite** web app, a **React Native / Expo** mobile app, and a **FastAPI + LangGraph** AI service.

[Read more about this project on DeepWiki.](https://deepwiki.com/sumitkar-in/boilerplate)

---

## Why This Workspace

Every business runs on a mix of shared core primitives (auth, permissions, documents, notifications) and day-to-day operational suites (**Task Management**, **HRMS**, and **Billing & Accounting**). This workspace lets you run one codebase across any number of business units or customer organizations:

- **Task Management & Productivity.** Built-in Tasks, Notes, Calendar, Visitor tracking, and BPQL dynamic filtered queries keep teams aligned across projects and operations.
- **HRMS & Payroll.** Manage Employees, Departments, People directory, salary structures, payroll runs, statutory rules (TDS, PF/ESI/PT), payslip PDFs, bank files, loan recovery, and reimbursements.
- **Billing & Accounting.** Full double-entry Accounting (ledgers, vouchers, invoices, GST/VAT tax engine, bank reconciliation, financial reports, year close), Retail counter billing and purchases, Inventory, Assets, and Loans.
- **Isolated per business/tenant.** Each tenant gets its own PostgreSQL schema, its own users and RBAC roles, its own SMTP/notification settings, and its own feature flags.
- **Modular & extensible.** Every business module sits behind a feature key (off by default, except Calendar and Retail), loads lazily on web and mobile, and can be extended cleanly with built-in code generators.

---

## Business & Platform Modules

| Area | Modules |
|------|---------|
| **Billing & Accounting** | Accounting (ledgers, vouchers, invoices, GST/VAT tax engine, bank, reports, year close), Retail (counter billing, bills, purchases), Inventory, Assets, Loans, CRM |
| **HRMS & People** | Employees, Departments, People (phase 1), Payroll (structures, runs, TDS, PF/ESI/PT rules, payslip PDF, bank file, loan recovery, reimbursements) |
| **Task Management & Productivity** | Tasks, Notes, Calendar, Visitors, BPQL (dynamic filtered queries) |
| **Platform** | Tenants and provisioning, auth (JWT, refresh rotation, TOTP two-factor, invites, impersonation), RBAC, audit log, feature flags, notifications (email and webhook, per-tenant SMTP), documents, org and departments |
| **AI** | Knowledge Bot: a Python (FastAPI + LangGraph) service that answers from tenant data through a signed, tenant-bound API |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **API** | NestJS 12, Drizzle ORM, class-validator, BullMQ worker, Pino logging, Prometheus metrics |
| **Database** | PostgreSQL 16, schema per tenant, SQL migrations in `drizzle/` and per module |
| **Queue & Cache** | Redis 7 (BullMQ, throttling, caching) |
| **Web** | React 19, Vite, Tailwind CSS 4, react-router 7, i18next, Storybook |
| **Mobile** | React Native 0.89, Expo 59, secure token storage |
| **Shared** | `@boilerplate/contracts` (types, roles, feature keys), `@boilerplate/ui-common` (components, HTTP client, `AdvancedDataTable`) |
| **AI** | Python (3.14 in the image), FastAPI, LangGraph, Ollama |
| **Infra** | Docker Compose, Nginx, MinIO (S3), Prometheus, Grafana, Loki, k6 load tests |

---

## Architecture & Core Principles

- **Multi-tenancy.** Every tenant request resolves a tenant, then all data access goes through `withTenantDb()`, which pins the connection to that tenant's schema. Nothing joins across schemas and a tenant ID in a request body is ignored.
- **Module boundaries.** Backend modules live in `apps/api/src/modules/<feature>/` (module, controller, service, `dto/`, `entities/`, `migrations/`, `jobs/`, `domain/`). They never import each other's internals: they call an exported service or publish a domain event through the outbox (for example, Payroll posts to Accounting by event).
- **Money & ledger integrity.** Amounts are integer minor units (`bigint` plus a three-letter currency), rounded in one place and allocated exactly. Posted, approved, and locked records never change; a correction is a new document.
- **Rules as data.** Statutory values (GST, PF, ESI, PT, TDS) are dated, versioned rule data, not hardcoded constants. Presets ship as `verified: false` and remain planning defaults until an adviser signs off.
- **Background work.** CSV import and export, notification delivery, and scheduled jobs run in the BullMQ worker, never in the API process.
- **Notifications.** An `EmailAdapter` port supports both a tenant's own SMTP server (password sealed with AES-256-GCM, host checked against private address ranges) and platform mail settings. See ADR 0107.

---

## Repository Structure

```
boilerplate/
├── apps/
│   ├── api/          NestJS REST API & BullMQ worker (multi-tenant, JWT auth, RBAC)
│   ├── web/          React + Vite web application (Tailwind CSS, Storybook)
│   ├── mobile/       React Native + Expo mobile app
│   └── ai/           FastAPI + LangGraph Knowledge Bot service
├── packages/
│   ├── ui-common/    Shared React components, hooks, HTTP client, and theming
│   └── contracts/    Shared TypeScript types, roles, feature keys, and DTOs
├── infra/
│   └── docker/       Docker Compose services, Nginx reverse proxy, observability
├── drizzle/          Core database migration SQL files
├── docs/             Architecture docs, ADRs, module specs, and runbooks
├── scripts/          CLI generators, database scripts, and release tooling
└── skills/           Step-by-step engineering recipes for modules and conventions
```

---

## Running the Workspace

### 1. Environment Configuration

Copy `.env.example` to `.env` and configure the required variables:

```bash
cp .env.example .env
```

The API does not start until `MFA_KEYS` is set, and stored secrets cannot be saved without `SMTP_SECRET_KEYS`. Employee PAN, Aadhaar, UAN and bank numbers also need `HR_PII_KEYS` and `HR_PII_INDEX_KEY` (see `.env.example`). Give each its own key and put the printed lines in `.env`:

```bash
echo "MFA_KEYS=1:$(openssl rand -hex 32)"
echo "SMTP_SECRET_KEYS=1:$(openssl rand -hex 32)"
```

Key environment variables:

| Variable | Purpose |
|----------|---------|
| `JWT_SECRET` | Signs access tokens. Required in production. |
| `MFA_KEYS` | `key-id:64-hex` list that seals authenticator seeds. Supports rotation. |
| `SMTP_SECRET_KEYS` | Same format. Seals tenant SMTP passwords, webhook signing secrets, online shop secrets and the HubSpot token; without it those cannot be saved. Must differ from `MFA_KEYS`. |
| `MAIL_*` | Platform mail server used when a tenant has no SMTP of its own. Empty `MAIL_HOST` captures mail in memory. |
| `SMTP_ALLOW_PLAIN` | Allows unencrypted tenant SMTP. Development only. |
| `TRUST_PROXY_HOPS` | Proxies in front of the API, for correct client addresses (1 behind the bundled Nginx). |
| `COMPOSE_PROFILES` | Optional stacks: `observability`, `api`, `minio`. |
| `AI_ENABLED`, `AI_SIGNING_KEY`, `OLLAMA_*` | Knowledge Bot and its model origin. |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MINIO_ROOT_*` | Object storage credentials. |

### 2. Start Services & Databases

```bash
# Start infrastructure (Postgres, Redis, Nginx)
pnpm docker:up

# Install workspace dependencies
pnpm install

# Migrate and seed the database
pnpm db:fresh

# Start development servers
pnpm dev:api
pnpm dev:worker
pnpm dev:web
pnpm dev:mobile   # optional
```

Do not run the Docker `api` and `worker` containers at the same time as these: they share the Redis queue but not the uploads folder, so a container can take your export job and your API then cannot find the file. Stop them with `docker compose -f infra/docker/docker-compose.yml --env-file .env stop api worker`.

> **Super-admin login:** `https://localhost/super-admin/login`  
> **Default tenant:** `https://localhost` (slug: `demo`)

### Storybook (`@boilerplate/ui-common`)

Preview shared UI components (`packages/ui-common`) without running the API or database:

```bash
# Start Storybook dev server (http://localhost:6006)
pnpm storybook

# Build the static Storybook bundle (outputs to apps/web/storybook-static)
pnpm --filter web build-storybook
```

Stories live in `apps/web/src/stories/*.stories.tsx` and import components from `@boilerplate/ui-common`.

### Observability Stack

Enable the bundled Grafana + Prometheus + Loki stack in `.env`:

```ini
COMPOSE_PROFILES=observability,api,minio
OBSERVABILITY_ENABLED=true
```

Then run `pnpm docker:up`. Grafana is available at `https://localhost/grafana`.

---

## Backup and restore

`docker compose -f infra/docker/docker-compose.yml --env-file .env --profile backup up -d backup` takes a backup of the
database and the local uploads every `BACKUP_INTERVAL_SECONDS` into `backups/`, and keeps `BACKUP_KEEP_DAYS` days.

Restore always goes into a new database, never over the running one:

```sh
docker compose -f infra/docker/docker-compose.yml --env-file .env run --rm --no-deps --entrypoint sh backup \
  /scripts/restore.sh /backups/<time> app_db_restored
```

Check it, then point `DATABASE_URL` at it. Backups stay on this machine and are not encrypted: copy them somewhere
safe and protected yourself. Files kept in S3 or MinIO are not included.

## Security

- Routes sit behind the auth guard, RBAC, and the module feature key. A test fails the build if a tenant route declares no permission, role, or explicit shared access.
- Login, refresh, two-factor, and invite routes are throttled per client address and hashed account, with counters in Redis. Set `TRUST_PROXY_HOPS` to match the proxies in front of the API.
- Two-factor authenticator seeds are encrypted at rest (`MFA_KEYS`); tenant SMTP passwords use a separate key (`SMTP_SECRET_KEYS`). The API refuses to start if keys are shared between purposes.
- Admin tools (Grafana, pgAdmin, diagnostics) are served on a second Nginx listener bound to `127.0.0.1:8443`, not on the public listener.
- The AI service accepts only requests signed by the API, bound to one tenant and route, and only communicates with an approved model origin. Its dependencies are hash-locked and its image is scanned in CI.
- Secrets live only in `.env` or the config service. `pnpm security:audit` runs the CVE audit and secret scan, enforced by pre-commit hooks and CI.
- Reports and rollout notes: [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md), [`docs/security-rollout.md`](docs/security-rollout.md).

---

## Extending the Workspace

### Code Generators

Enforce architectural consistency with built-in scaffolding generators rather than copy-pasting:

```bash
# Backend module (controller + service + entity + DTOs)
pnpm generate:module --name=orders

# Model for an existing module (entity + migration)
pnpm generate:model --module=notifications --prefix=nt --model=thing --fields=name:string

# Database entity
pnpm generate:entity --name=order

# Full CRUD endpoints and service layer
pnpm generate:crud --name=orders

# Frontend React module (page + API client + routes + module config)
pnpm generate:frontend-module --name=orders --platform=web

# Scheduled job, k6 load scenario, Grafana dashboard
pnpm generate:cron-job
pnpm generate:k6-scenario --model=orders --fields=name:string
pnpm generate:grafana-dashboard --module=orders
```

### Working Conventions

- **Generator first.** New models, modules, pages, cron jobs, k6 scenarios, and dashboards come from `pnpm generate:*`.
- **Decisions.** Architecture decisions are ADRs in [`docs/adr/`](docs/adr/); write one before changing a module boundary.
- **Skills.** `skills/` holds step-by-step recipes (adding endpoints, permissions, tenant tables, migrations, statutory components, and more).
- **Scoped PRs.** Keep changes to one task per pull request, behind a feature key, with unit tests on pure calculations.
- **Roadmap & status.** Active status, pending work, and delivery order are tracked in [`plan.md`](plan.md).

---

## Testing, Quality & Pre-commit Hooks

```bash
pnpm lint && pnpm build && pnpm --filter api test   # PR gate
pnpm --filter api test:e2e                          # integration tests against Postgres and Redis
pnpm security:audit                                 # CVE audit plus secret scan
k6 run tests/k6/main.js                             # load tests (see skills/k6-testing)
```

The API includes unit tests for pure calculations (money, tax, payroll, loans) and e2e suites that provision a throwaway tenant per run. The AI service has its own pytest suite under `apps/ai/tests`.

Every commit automatically runs four gates via **Husky**:

1. **Lint** (`lint-staged`) — ESLint `--fix` on staged `.ts` / `.tsx` files
2. **Tests** — All API unit tests (no database required)
3. **E2E tests** — API integration flows against the local test database
4. **Security audit** (`pnpm audit --audit-level=high`) — blocks on HIGH/CRITICAL CVEs

Commit messages are enforced via a **Husky `commit-msg` hook** running [commitlint](https://commitlint.js.org/) with [Conventional Commits](https://www.conventionalcommits.org/) (`commitlint.config.js`):

```
<type>(<optional scope>): <short description>

feat: add user avatar upload
fix(auth): handle expired refresh token
chore: bump eslint to v9
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

---

## Releasing Versions

```bash
# Validate lint, build, and tests before cutting a release
pnpm release:check

# Preview the version bump (no changes written)
pnpm release:version patch --dry-run

# Apply the version bump across all workspaces
pnpm release:version patch

# Refresh lockfile metadata
pnpm install --lockfile-only
```

---

## Documentation

| Doc | Description |
|-----|-------------|
| [Architecture Overview](docs/multi-tenant-modular-boilerplate-architecture.md) | NestJS architecture, request lifecycle, multi-tenancy design |
| [Operational Runbook](docs/runbook.md) | SOPs for daily operations, DB management, troubleshooting |
| [Plan and Status](plan.md) | What is built, what is pending, delivery order |
| [Module Specs](docs/modules/index.md) | Accounting, Tax, Payroll, CRM, and other modules |
| [Decisions (ADRs)](docs/adr/) | Architecture decision records |
| [Engineering Guides](docs/guides/README.md) | Data, money, security, testing, and frontend practices |
| [Folder Map](docs/FOLDER-STRUCTURE.md) | Where each kind of code lives |

**[Browse the full docs folder →](docs/)**
