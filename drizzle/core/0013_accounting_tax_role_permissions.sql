-- T-178: read access to the tax resources for members and viewers of existing tenants. Admins already hold
-- accounting:*. Additive and idempotent. 0010 stays as applied; the role-migrations spec checks that
-- 0010 plus 0013 together equal the role grants in packages/contracts.
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('member', '["accounting:tax-codes:read","accounting:tax-rates:read","accounting:tax-settings:read","accounting:tax-profiles:read"]'),
    ('viewer', '["accounting:tax-codes:read","accounting:tax-rates:read","accounting:tax-settings:read","accounting:tax-profiles:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
