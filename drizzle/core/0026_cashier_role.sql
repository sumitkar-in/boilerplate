-- The cashier preset for tenants that already exist. A tenant's own role of that key is left as it is.
-- Must mirror CASHIER_ROLE_PERMISSIONS in packages/contracts (checked by role-migrations.spec.ts).
INSERT INTO tenant_roles (tenant_id, key, name, description, permissions, is_system)
SELECT t.id, 'cashier', 'Cashier', 'Bill and take payment at the counter',
  '["tenant:settings:read","org:branches:read","retail:bills:read","retail:bills:create","retail:settings:read","inventory:items:read","inventory:warehouses:read","inventory:categories:read","accounting:parties:read","accounting:parties:create","accounting:tax-codes:read"]'::jsonb, true
FROM tenants t
ON CONFLICT (tenant_id, key) DO NOTHING;
