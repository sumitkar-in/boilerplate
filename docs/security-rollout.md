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
