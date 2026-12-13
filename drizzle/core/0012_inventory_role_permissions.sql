-- Adds the inventory permissions to the system roles of existing tenants.
-- Additive and idempotent. Must mirror the role permissions in packages/contracts (checked by role-migrations.spec.ts).
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["inventory:*"]'),
    ('member', '["inventory:items:read","inventory:categories:read","inventory:uoms:read","inventory:warehouses:read","inventory:documents:read","inventory:transfers:read","inventory:reports:read","inventory:settings:read","inventory:documents:create","inventory:transfers:create","inventory:transfers:dispatch","inventory:transfers:receive"]'),
    ('viewer', '["inventory:items:read","inventory:categories:read","inventory:uoms:read","inventory:warehouses:read","inventory:documents:read","inventory:transfers:read","inventory:reports:read","inventory:settings:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
