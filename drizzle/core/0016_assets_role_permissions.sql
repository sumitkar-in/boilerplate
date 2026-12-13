-- Adds the assets permissions to the system roles of existing tenants.
-- Additive and idempotent. Must mirror the role permissions in packages/contracts (checked by role-migrations.spec.ts).
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["assets:*"]'),
    ('member', '["assets:categories:read","assets:assets:read","assets:depreciation:read","assets:disposals:read","assets:reports:read","assets:settings:read"]'),
    ('viewer', '["assets:categories:read","assets:assets:read","assets:depreciation:read","assets:disposals:read","assets:reports:read","assets:settings:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
