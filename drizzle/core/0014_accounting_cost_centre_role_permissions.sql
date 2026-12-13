-- Cost centres (ADR 0095): read access for members and viewers of existing tenants. Admins already hold
-- accounting:*. Additive and idempotent.
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('member', '["accounting:cost-centres:read"]'),
    ('viewer', '["accounting:cost-centres:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
