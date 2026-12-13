# Delivery and Operations

Legend: **[now]** already true in the boilerplate · **[adopt]** introduce with the first module that needs it (CRM / Accounting / HRMS / Payroll) · **[later]** hardening backlog.

1. **One task = one deployable PR series** [now]: tests, additive migrations, docs and a feature flag when user-facing (`skills/write-task-pr`).
2. **New modules default off** [now]: `feature.json` `defaultEnabled: false`; enable for an internal tenant first, then others. Kill-switch risky paths (payroll lock, voucher posting, e-invoice submit) with their own flags [adopt].
3. **Expand -> migrate -> contract** across at least two releases for schema changes.
4. **Branching** [now]: short-lived branches, Conventional Commits (commitlint + husky), CI `ci.yml`; two reviewers for money/payroll/security changes [adopt: CODEOWNERS].
5. **Release** [now]: `scripts/release-version.js` bumps all workspace versions; tag `vX.Y.Z`; never move tags (`skills/release-core-version`).
6. **Observability first** [now]: Prometheus + Loki + Grafana provisioned in `infra/docker`; each module gets a dashboard (`pnpm generate:grafana-dashboard --module=<key>`) before its flag is enabled.
7. **Runbooks**: every operational procedure in `docs/runbook.md`; rehearse on staging (`skills/run-migration-safely`).
8. **Backups verified** before production migrations; restore drills on a schedule.
9. **Targets** [adopt]: API read p95 < 300 ms, write p95 < 600 ms; voucher posting p95 < 50 ms for a 10-line voucher; payroll run for 5k employees < 15 min (verify with k6).
10. **Post-incident reviews** blameless; follow-ups tracked as issues.
11. **Run modes** [now]: full stack `pnpm docker:up`; or Node on host (`pnpm dev:api`, `dev:worker`, `dev:web`) with Postgres/Redis in Docker; env-only differences (`docs/local-setup.md`).
