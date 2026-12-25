-- Voucher drafts (ADR 0127) for existing tenants. Admins already hold accounting:*. Additive and idempotent.
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('member', '["accounting:voucher-drafts:read","accounting:voucher-drafts:create","accounting:voucher-drafts:update","accounting:voucher-drafts:delete"]'),
    ('viewer', '["accounting:voucher-drafts:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
