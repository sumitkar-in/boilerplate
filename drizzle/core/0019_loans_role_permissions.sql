-- Adds the loans permissions to the system roles of existing tenants.
-- Additive and idempotent. Must mirror the role permissions in packages/contracts (checked by role-migrations.spec.ts).
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["loans:*"]'),
    ('member', '["loans:products:read","loans:accounts:read","loans:events:read","loans:reports:read","loans:settings:read"]'),
    ('viewer', '["loans:products:read","loans:accounts:read","loans:events:read","loans:reports:read","loans:settings:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
