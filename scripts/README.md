# scripts/

Referenced by `package.json`, `setup.sh` and docs; paths are stable, do not move without updating them.

| Path | Purpose | Run with |
|---|---|---|
| `create-boilerplate.js` | Create a new project from this boilerplate | `pnpm create:local` |
| `rename-project.js` | Rename the project across the repo | `pnpm rename:project` |
| `release-version.js` | Bump all workspace versions | `pnpm release:version` |
| `dev.js` | Local dev runner (API, worker, web) | `pnpm dev` |
| `generate-dev-certs.sh` | Dev TLS certs for docker compose | runs before `pnpm docker:up` |
| `seed-bpql-dummy.ts` | BPQL demo data | `pnpm seed:bpql` |
| `database/` | Core and tenant migrations, tenant creation, feature enablement, super-admin seed, clean | `pnpm migrate:*`, `pnpm tenant:create`, `pnpm seed:super-admin`, `pnpm db:clean` |
| `generators/` | Code generators (module, entity, crud, frontend-module, cron-job, k6, grafana) | `pnpm generate:*`; see `skills/code-generation` |
| `debug/` | Manual Playwright smoke scripts against a running stack (`localhost:5173`). One per area, shared helper in `playwright-helper.js`; screenshots are gitignored | `cd scripts/debug && pnpm i && node <area>.js` |
