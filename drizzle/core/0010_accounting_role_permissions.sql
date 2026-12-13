-- Adds the accounting permissions to the system roles of tenants that existed before the accounting module.
-- Additive and idempotent. Must mirror ACCOUNTING_ROLE_PERMISSIONS in packages/contracts/src/accounting.ts
-- (checked by role-migrations.spec.ts).
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["accounting:*"]'),
    ('member', '["accounting:groups:read","accounting:ledgers:read","accounting:voucher-types:read","accounting:vouchers:read","accounting:periods:read","accounting:parties:read","accounting:bills:read","accounting:tax-lines:read","accounting:bank-accounts:read","accounting:reconciliations:read","accounting:reports:read","accounting:vouchers:create","accounting:parties:create","accounting:parties:update"]'),
    ('viewer', '["accounting:groups:read","accounting:ledgers:read","accounting:voucher-types:read","accounting:vouchers:read","accounting:periods:read","accounting:parties:read","accounting:bills:read","accounting:tax-lines:read","accounting:bank-accounts:read","accounting:reconciliations:read","accounting:reports:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
