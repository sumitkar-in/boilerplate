-- Adds the CRM permissions to the system roles of tenants that existed before the crm module.
-- Additive and idempotent: existing permissions are kept, duplicates removed.
-- Must mirror CRM_ROLE_PERMISSIONS in packages/contracts/src/crm.ts (checked by crm-role-migration.spec.ts).
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["crm:*"]'),
    ('member', '["crm:accounts:read","crm:accounts:create","crm:accounts:update","crm:accounts:delete","crm:contacts:read","crm:contacts:create","crm:contacts:update","crm:contacts:delete","crm:leads:read","crm:leads:create","crm:leads:update","crm:leads:delete","crm:deals:read","crm:deals:create","crm:deals:update","crm:deals:delete","crm:activities:read","crm:activities:create","crm:activities:update","crm:activities:delete","crm:notes:read","crm:notes:create","crm:notes:update","crm:notes:delete","crm:pipelines:read","crm:leads:convert"]'),
    ('viewer', '["crm:accounts:read","crm:contacts:read","crm:leads:read","crm:deals:read","crm:pipelines:read","crm:activities:read","crm:notes:read"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
