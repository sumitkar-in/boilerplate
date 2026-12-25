-- The guest preset for tenants that already exist.
INSERT INTO tenant_roles (tenant_id, key, name, description, permissions, is_system)
SELECT t.id, 'external-guest', 'Guest', 'An outside person who sees only the projects they are added to',
  '[]'::jsonb, true
FROM tenants t
ON CONFLICT (tenant_id, key) DO NOTHING;
