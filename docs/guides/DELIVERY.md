# Delivery and Operations

1. **One task = one deployable PR series** (`tasks/`). Each lands with tests, migrations (additive), docs and a release flag when user-facing.
2. **Flags default off in production**; enable for internal tenant → % rollout → all. Kill switches for risky paths (payroll lock, posting, e-document submit).
3. **Expand → migrate → contract** for schema changes across at least two releases.
4. **Trunk-based** with short-lived branches; Conventional Commits; protected `main`; required code owners (two for money/security/statutory).
5. **Release** only through the manual workflow (dry run first, environment approval, immutable tags, provenance).
6. **Observability first**: every new job/endpoint has metrics, logs with requestId/tenantId, and a dashboard panel before enabling the flag.
7. **Runbooks** for every operational procedure; rehearsed on staging.
8. **Backups verified** before any migration; restore drills weekly (automated) and quarterly (manual).
9. **SLOs**: API p95 < 300 ms for reads, < 600 ms for writes; posting p95 < 50 ms for a 10-line voucher; payroll 5k employees < 15 min.
10. **Post-incident reviews** blameless, with action items tracked as tasks.
