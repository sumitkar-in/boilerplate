-- Sales ships enabled, like retail. The module's tables come from `pnpm migrate:module sales`.
INSERT INTO feature_flags (tenant_id, feature_key, enabled, enabled_at)
SELECT id, 'sales', true, now() FROM tenants
ON CONFLICT (tenant_id, feature_key) DO UPDATE SET enabled = true, enabled_at = coalesce(feature_flags.enabled_at, now());
