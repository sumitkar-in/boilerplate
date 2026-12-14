# Security rollout for audit H01–H09

## Before upgrading

1. Back up the registry, user tables, tenant schemas and current key material. Test restoring them in isolation. Check that each registry entry maps to exactly one owned schema. The following read-only check must return no rows. Resolve discrepancies manually with the data owner. Never automatically truncate, rename or drop an ambiguous schema.

   ```sql
   SELECT id, slug, schema_name
   FROM public.tenants
   WHERE schema_name !~ '^tenant_[a-z0-9_]+$'
      OR octet_length(schema_name) > 63
      OR NOT EXISTS (
        SELECT 1 FROM pg_namespace WHERE nspname::text = schema_name
      );
   ```

2. Provision a separate random 32-byte key in a secret manager for each purpose and environment. Set `MFA_KEYS` to a key ID, a colon and 64 hex digits. Use the same ordered key list on every API instance. Avoid logging values. Keep a recoverable copy separate from database backups. The local setup script generates missing development keys. Losing the key prevents active authenticator verification.
3. For optional AI, set a separate `AI_SIGNING_KEY` of 64 hex digits on the API and Python service. Approve a model origin and verify its identity, TLS, network policy and retention terms as described in [the AI guide](../apps/ai/README.md). Leave AI disabled until approved. Stop old AI replicas. Existing direct clients must adopt the signed snapshot protocol.
4. Stop older writers before applying [core migration 0022](../drizzle/core/0022_security_controls.sql) with the project's core migration command using the updated image. It validates existing mappings, makes them immutable, creates MFA and deletion records, and clears unconfirmed legacy seeds. Users with incomplete setup begin again.
5. Start one updated API instance. Before serving requests it validates stored seeds and encrypts legacy active seeds transactionally. Budget startup time for a scan and locks on enrolled users. Verify an enrolled account and a first-owner enrollment using controlled test identities before adding replicas. Do not roll back to a plaintext-only API after conversion. Roll forward with compatible keys or restore the matched application, data and keys together.

## Operational checks

- **H01–H03** — An unenrolled user under mandatory policy can check identity, enroll and sign out. Confirm setup after a policy change and refresh. Existing factor replacement needs the current authenticator code. Pending enrollment expires after ten minutes. Confirmation rotates recovery codes and records an in-app replacement notice. This release does not send external email or SMS.
- **H04–H05** — Use registry mappings instead of deriving schema names from slugs. A committed deletion leaves an ID and timestamp receipt. Verify tenant cache eviction, external files, backup retention and any independently operated replicas. The database transaction cannot erase external storage. A cache error after commit requires operational reconciliation against the receipt.
- **H06–H09** — PostgreSQL holds current knowledge records. Each AI request transmits the tenant's current source content and enabled skill instructions to the trusted Python service. Size-test representative workspaces before rollout. New reads exclude committed removals. This change does not recall in-flight prompts, old chat messages or previously sent content. Reconcile and securely retire legacy AI JSON directories, detached volumes and backups under the agreed retention policy. No legacy volume was erased by the code change.
- A single AI process maintains replay state in memory. For multi-process or multi-replica deployments, introduce a shared atomic nonce store before scaling. Verify clock synchronization, network isolation and certificate trust on the target deployment.

## Rotate MFA keys

Keep the old ID and key unchanged. First distribute both keys with the old one first to all instances. Once all readers understand the new key, place the new one first and restart in a coordinated maintenance window. Startup rewrites active seeds under the first key. Keep the previous key until all old writers have stopped, outstanding ten-minute enrollments have expired or completed, and a final conversion pass has succeeded. Confirm counts by key ID without exporting secret values. Preserve historical keys separately for any retained backups that need them.

## Local verification

Use disposable databases for E2E tests. The automated coverage includes [security lifecycle tests](../apps/api/test/security-controls.e2e-spec.ts), [schema boundaries](../apps/api/src/core/database/tenant-schema.spec.ts), [encryption and rotation](../apps/api/src/core/auth/two-factor.service.spec.ts), [knowledge operations](../apps/api/src/modules/knowledge-bot/knowledge-bot.service.spec.ts) and [AI authentication tests](../apps/ai/tests/test_security.py). Browser, device, real model and deployment verification remain separate release checks.

## Audit follow-ups (M01 to M13, L01, L02)

- **M01 login throttling.** Sensitive auth routes (login, super-admin login, two-factor login, refresh, invite accept) share one counter per client address and hashed account, kept in Redis so the limit holds across API instances. If Redis is down, each instance counts in memory. Set `TRUST_PROXY_HOPS` to the number of proxies in front of the API (1 behind the bundled nginx), or every client shares one counter. A gateway limit in front is still recommended.
- **M02 web tokens.** Still in `localStorage`. The impersonation backup in `sessionStorage` is now removed on every session clear, including final logout. Moving the refresh token to an HttpOnly cookie needs CSRF protection and CORS credentials and is not done.
- **M03 mobile tokens.** Stored with `expo-secure-store`. Values left in AsyncStorage by older builds are moved once and deleted. Writes are queued and logout waits for them. Verify on a device after restart and after a failed write.
- **M04 session lifetime.** The server decides: the access token lives `ACCESS_TOKEN_TTL_SECONDS` (default 900) and a refresh token `REFRESH_TOKEN_TTL_DAYS` (default 30), absolute from login. The "idle timeout minutes" setting is a web-only convenience that signs the tab out; it does not shorten the server limits and mobile and API clients ignore it.
- **M05 permission metadata.** `test/permission-coverage.e2e-spec.ts` fails when a tenant-module route has no `@Permissions()`, `@Roles()` or `@SharedAccess(reason)`. The guard itself still allows a route with no metadata, so the test is the control: keep it in CI.
- **M08 audit writes.** The record is still written after the response, but it is retried (`AUDIT_WRITE_RETRIES`, `AUDIT_WRITE_RETRY_DELAY_MS`), a final failure increments `audit_log_write_failures_total` (Prometheus rule `AuditRecordLost` in `infra/docker/prometheus/alerts.yml`) and is logged as `audit.write_failed` without request data. A crash between the response and the write can still lose a record; a transactional outbox is not done.
- **M10 admin ingress.** Diagnostics, Grafana and pgAdmin are no longer on the public nginx server. They are on a second server on port 8443, published on the host loopback only (`127.0.0.1:8443`). Reach them through an SSH tunnel or VPN, for example `https://localhost:8443/grafana/`. Review the rendered production routes and network policy.
- **M11 object storage.** The `minio` profile has no default credentials. `setup.sh` generates `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` (bootstrap only) and a separate `S3_ACCESS_KEY`/`S3_SECRET_KEY` for the application, which the bucket setup restricts to the one bucket. Existing `.env` files with `minioadmin` are replaced by `setup.sh`. The MinIO images could not be pulled when this was written, so the bucket setup script has not been run.
- **M12 build contexts.** `.dockerignore` excludes keys, certificates and uploads. The nginx image no longer contains a generated key: mount `self-signed.crt` and `self-signed.key` at `/etc/nginx/certs` or nginx will not start.
- **M13 Python.** `apps/ai/requirements.lock` is hash-locked for Python 3.14 and the image installs it with `--require-hashes` (regenerate steps in `apps/ai/README.md`). CodeQL analyses Python and CI scans the AI image with Trivy (high and critical, fixable findings fail the job).
- **L01 / L02.** The stale audit exception is removed and `pnpm audit` is clean without it. The secret scanner now scans docs, seed scripts and workflows, has fixtures proving each rule fires (`pnpm security:secrets:test`), and `scripts/seed-bpql-dummy.ts` takes its password from `SEED_ADMIN_PASSWORD`. A repository-wide history scan was not run.
