-- Retail ships enabled for every tenant (its feature.json says defaultEnabled). Tenants that already exist get the
-- flag here; the module's own tables are created by `pnpm migrate:module retail`, which runs for enabled tenants.
INSERT INTO feature_flags (tenant_id, feature_key, enabled, enabled_at)
SELECT id, 'retail', true, now() FROM tenants
ON CONFLICT (tenant_id, feature_key) DO UPDATE SET enabled = true, enabled_at = coalesce(feature_flags.enabled_at, now());
