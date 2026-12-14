# Multi-Tenant Boilerplate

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

A robust, modular, multi-tenant boilerplate designed to accelerate scalable software development. Features a high-performance **NestJS REST API**, a **React + Vite** web application, and a cross-platform **React Native / Expo** mobile application — all wired together in a pnpm monorepo.

[Read more about this project on DeepWiki.](https://deepwiki.com/sumitkar-in/boilerplate)

## Community

[View stargazers](https://github.com/sumitkar-in/boilerplate/stargazers) · [View forks](https://github.com/sumitkar-in/boilerplate/network/members) · [View contributors](https://github.com/sumitkar-in/boilerplate/graphs/contributors)

---

## What is inside

One codebase for a multi-tenant business platform. Each tenant gets its own Postgres schema, its own users and roles, and only the modules it switches on.

| Area | Modules |
|------|---------|
| **Platform** | Tenants and provisioning, auth (JWT, refresh rotation, TOTP two-factor, invites, impersonation), RBAC, audit log, feature flags, notifications (email and webhook, per-tenant SMTP), documents, org and departments |
| **Business** | CRM, Accounting (ledgers, vouchers, invoices, GST/VAT tax engine, bank, reports, year close), Inventory, Retail (counter, bills, purchases), Assets, Loans |
| **People** | Employees, Departments, People (phase 1), Payroll (structures, runs, TDS, PF/ESI/PT rules, payslip PDF, bank file, loan recovery, reimbursements) |
| **Productivity** | Tasks, Notes, Calendar, Visitors, BPQL (dynamic filtered queries) |
| **AI** | Knowledge Bot: a Python (FastAPI + LangGraph) service that answers from tenant data through a signed, tenant-bound API |

Every business module has its own feature key, is off by default (Calendar and Retail excepted), and loads lazily on the web and mobile apps only for tenants that have it.

## Tech stack

| Layer | Technology |
|-------|-----------|
| API | NestJS 12, Drizzle ORM, class-validator, BullMQ worker, Pino logging, Prometheus metrics |
| Database | PostgreSQL 16, schema per tenant, SQL migrations in `drizzle/` and per module |
| Queue and cache | Redis 7 (BullMQ, throttling, caching) |
| Web | React 19, Vite, Tailwind CSS 4, react-router 7, i18next, Storybook |
| Mobile | React Native 0.89, Expo 59, secure token storage |
| Shared | `@boilerplate/contracts` (types, roles, feature keys), `@boilerplate/ui-common` (components, HTTP client, `AdvancedDataTable`) |
| AI | Python (3.14 in the image), FastAPI, LangGraph, Ollama |
| Infra | Docker Compose, Nginx, MinIO (S3), Prometheus, Grafana, Loki, k6 load tests |

## How it fits together

- **Multi-tenancy.** Every tenant request resolves a tenant, then all data access goes through `withTenantDb()`, which pins the connection to that tenant's schema. Nothing joins across schemas and a tenant id in a request body is ignored.
- **Modules.** Backend modules live in `apps/api/src/modules/<feature>/` (module, controller, service, `dto/`, `entities/`, `migrations/`, `jobs/`, `domain/`). They never import each other's internals: they call an exported service or publish a domain event through the outbox. Payroll posts to Accounting by event.
- **Money.** Amounts are integer minor units (`bigint` plus a three-letter currency), rounded in one place and allocated exactly. Posted, approved and locked records never change; a correction is a new document.
- **Rules as data.** Statutory values (GST, PF, ESI, PT, TDS) are dated, versioned rule data, not constants. Presets ship as `verified: false` and stay planning defaults until an adviser signs off.
- **Background work.** CSV import and export, notification delivery and scheduled jobs run in the BullMQ worker, never in the API process.
- **Notifications.** An `EmailAdapter` port with two adapters: a tenant's own SMTP server (password sealed with AES-256-GCM, host checked against private address ranges) or the platform mail settings. See ADR 0107.

## Security

- Routes sit behind the auth guard, RBAC and the module feature key. A test fails the build if a tenant route declares no permission, role or explicit shared access.
- Login, refresh, two-factor and invite routes are throttled per client address and hashed account, with counters in Redis. Set `TRUST_PROXY_HOPS` to the number of proxies in front of the API.
- Two-factor authenticator seeds are encrypted at rest (`MFA_KEYS`); tenant SMTP passwords use a separate key (`SMTP_SECRET_KEYS`). The API refuses to start if keys are shared between purposes.
- Admin tools (Grafana, pgAdmin, diagnostics) are on a second Nginx server bound to `127.0.0.1:8443`, not on the public listener.
- The AI service accepts only requests signed by the API, bound to one tenant and route, and only talks to an approved model origin. Its dependencies are hash-locked and its image is scanned in CI.
- Secrets live only in `.env` or the config service. `pnpm security:audit` runs the CVE audit and a secret scan, both part of the pre-commit hook and CI.
- Reports and rollout notes: [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md), [`docs/security-rollout.md`](docs/security-rollout.md).

## Key environment variables

Copy `.env.example` to `.env` (or run `./setup.sh`, which generates random secrets). The ones that matter first:

| Variable | Purpose |
|----------|---------|
| `JWT_SECRET` | Signs access tokens. Required in production. |
| `MFA_KEYS` | `key-id:64-hex` list that seals authenticator seeds. Supports rotation. |
| `SMTP_SECRET_KEYS` | Same format, for tenant SMTP passwords. Must differ from `MFA_KEYS`. |
| `MAIL_*` | Platform mail server used when a tenant has no SMTP of its own. Empty `MAIL_HOST` captures mail in memory. |
| `SMTP_ALLOW_PLAIN` | Allows unencrypted tenant SMTP. Development only. |
| `TRUST_PROXY_HOPS` | Proxies in front of the API, for correct client addresses (1 behind the bundled Nginx). |
| `COMPOSE_PROFILES` | Optional stacks: `observability`, `api`, `minio`. |
| `AI_ENABLED`, `AI_SIGNING_KEY`, `OLLAMA_*` | Knowledge Bot and its model origin. |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MINIO_ROOT_*` | Object storage. No defaults; `setup.sh` generates them. |

## Testing and quality

```bash
pnpm lint && pnpm build && pnpm --filter api test   # the gate for every PR
pnpm --filter api test:e2e                          # integration tests against Postgres and Redis
pnpm security:audit                                 # CVE audit plus secret scan
k6 run tests/k6/main.js                             # load tests (see skills/k6-testing)
```

The API has unit tests for pure calculations (money, tax, payroll, loans) and e2e suites that provision a throwaway tenant per run. The AI service has its own pytest suite under `apps/ai/tests`.

## Working conventions

- **Generator first.** New models, modules, pages, cron jobs, k6 scenarios and dashboards come from `pnpm generate:*`. Do not hand-write what a generator produces.
- **Decisions.** Architecture decisions are ADRs in [`docs/adr/`](docs/adr/); write one before changing a module boundary.
- **Skills.** `skills/` holds the step-by-step recipes (add an endpoint, a permission, a tenant table, a migration, a statutory component, and more) that the generators and reviewers follow.
- **One task per pull request**, behind its feature key, with unit tests on pure calculations.
- **Where we are.** Status, pending work and the delivery order are in [`plan.md`](plan.md).

---

## ⚡ Create a New Project.

Scaffold a fresh project from this template with a **single `npx` command** — no cloning or manual renaming needed.

```bash
npx github:sumitkar-in/boilerplate <project-name>
```

### Examples

```bash
# Minimal — creates ./acme-ops/ with package name "acme-ops"
npx github:sumitkar-in/boilerplate acme-ops

# With a human-readable display name (used in UI, emails, docs)
npx github:sumitkar-in/boilerplate acme-ops --display-name="Acme Operations"

# Scaffold into the current empty directory
npx github:sumitkar-in/boilerplate .

# Pull from a specific branch (default: main)
npx github:sumitkar-in/boilerplate acme-ops --branch=develop

# Skip auto-creating a git repo in the new project
npx github:sumitkar-in/boilerplate acme-ops --skip-git
```

### What happens under the hood

| Step | What it does |
|------|-------------|
| **1. Clone** | Shallow-clones the repo from GitHub (`--depth=1`) |
| **2. Strip history** | Removes the original `.git` folder so you start clean |
| **3. Rename** | Replaces every occurrence of `boilerplate` / `Boilerplate` with your project name and display name across all source files, `package.json` manifests, and config files |
| **4. Git init** | Creates a fresh initial commit in the new project |

### After scaffolding

```bash
cd acme-ops

# Install all workspace dependencies
pnpm install

# Copy and configure environment variables
cp .env.example .env
# → Edit .env: set DATABASE_URL, REDIS_URL, JWT secrets, etc.

# Start the Dockerised infrastructure (Postgres, Redis, Nginx)
pnpm docker:up

# Run migrations and seed the super-admin account
pnpm db:fresh

# Start development servers (each in its own terminal tab)
pnpm dev:api       # NestJS API  →  https://localhost/api
pnpm dev:worker    # Background job worker
pnpm dev:web       # React web   →  https://localhost
pnpm dev:mobile    # Expo mobile (optional)
```

> **Super-admin login:** `https://localhost/super-admin/login`  
> **Default tenant:** `https://localhost` (slug: `demo`)

---

## 🔧 Rename an Existing Checkout

If you already have the repo cloned locally and just want to rename it in-place:

```bash
# Option A — use the pnpm workspace script
pnpm rename:project --name=acme-ops --display-name="Acme Operations"

# Option B — call the script directly
node scripts/rename-project.js acme-ops --display-name="Acme Operations"
```

Refresh the lockfile metadata after renaming:

```bash
pnpm install --lockfile-only
```

---

## 📁 Repository Structure

```
boilerplate/
├── apps/
│   ├── api/          NestJS REST API (multi-tenant, JWT auth, RBAC)
│   ├── web/          React + Vite frontend (shadcn/ui, Tailwind CSS)
│   └── mobile/       React Native + Expo mobile app
├── packages/
│   ├── ui-common/    Shared React components, hooks, and theming
│   └── contracts/    Shared TypeScript types, DTOs, and API schemas
├── infra/
│   └── docker/       Docker Compose services and Nginx reverse proxy
├── drizzle/          Database migration SQL files
├── docs/             Architecture docs, runbooks, and setup guides
└── scripts/          CLI generators and project scaffolding tools
```

---

## 🚀 Quick Start (existing checkout)

```bash
# 1. Start infrastructure (Postgres, Redis, Nginx)
pnpm docker:up

# 2. Install dependencies
pnpm install

# 3. Migrate and seed the database
pnpm db:fresh

# 4. Start the development servers
pnpm dev:api
pnpm dev:worker
pnpm dev:web
pnpm dev:mobile   # optional
```

### Storybook (`@boilerplate/ui-common` Component Catalog)

Storybook previews all shared UI components (`packages/ui-common`) without needing the API or database running:

```bash
# Start Storybook dev server (http://localhost:6006)
pnpm storybook

# Or build the static Storybook bundle (outputs to apps/web/storybook-static)
pnpm --filter web build-storybook
```

Stories live in `apps/web/src/stories/*.stories.tsx` and import components from `@boilerplate/ui-common`.

---

## 🛡️ Pre-commit Hooks

Every commit automatically runs four gates via **Husky**:

1. **Lint** (`lint-staged`) — ESLint `--fix` on staged `.ts` / `.tsx` files only
2. **Tests** — All API unit tests must pass (no database required)
3. **E2E tests** — API integration flows must pass against the local test database
4. **Security audit** (`pnpm audit --audit-level=high`) — blocks on HIGH/CRITICAL CVEs

```bash
# Run manually at any time
pnpm lint          # lint all workspaces
pnpm --filter api test  # run unit tests
pnpm --filter api test:e2e  # run e2e tests
pnpm audit --audit-level=high
```

Commit messages are enforced separately via a **Husky `commit-msg` hook** running
[commitlint](https://commitlint.js.org/) with the
[Conventional Commits](https://www.conventionalcommits.org/) ruleset
(`commitlint.config.js`):

```
<type>(<optional scope>): <short description>

feat: add user avatar upload
fix(auth): handle expired refresh token
chore: bump eslint to v9
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

```bash
# Check a message manually
echo "feat: add commitlint enforcement" | pnpm exec commitlint
```

---

## 🏗️ Code Generators

Enforce architectural consistency with built-in scaffolding generators. Always generate — never copy-paste:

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

See the `skills/` directory for architectural conventions each generator enforces.

---

## 📊 Observability Stack

The platform ships with a local Grafana + Prometheus + Loki stack.

Enable it in `.env`:

```ini
COMPOSE_PROFILES=observability,api,minio
OBSERVABILITY_ENABLED=true
```

Then run `pnpm docker:up`. Grafana is available at `https://localhost/grafana`.

---

## 📦 Releasing Versions

```bash
# Validate everything before cutting a release
pnpm release:check

# Preview the version bump (no changes written)
pnpm release:version patch --dry-run

# Apply the version bump across all workspaces
pnpm release:version patch
```

Refresh the lockfile metadata after a release:

```bash
pnpm install --lockfile-only
```

---

## 📚 Documentation

| Doc | Description |
|-----|-------------|
| [Local Setup Guide](docs/local-setup.md) | Prerequisites, Docker config, step-by-step setup |
| [Architecture Overview](docs/multi-tenant-modular-boilerplate-architecture.md) | NestJS architecture, request lifecycle, multi-tenancy design |
| [Operational Runbook](docs/runbook.md) | SOPs for daily operations, DB management, troubleshooting |
| [Setup Script Scenarios](docs/setup-sh-scenarios.md) | Using `./setup.sh` for environment resets and test runs |
| [Plan and status](plan.md) | What is built, what is pending, delivery order |
| [Module specs](docs/modules/index.md) | Accounting, Tax, Payroll, CRM and the other modules |
| [Decisions](docs/adr/) | Architecture decision records |
| [Engineering guides](docs/guides/README.md) | Data, money, security, testing and frontend practices |
| [Folder map](docs/FOLDER-STRUCTURE.md) | Where each kind of code lives |

**[Browse the full docs folder →](docs/)**
