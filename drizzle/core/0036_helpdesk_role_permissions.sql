-- Helpdesk grants for existing tenants. Grievances are left out on purpose.
UPDATE tenant_roles r
SET permissions = (
      SELECT COALESCE(jsonb_agg(DISTINCT p), '[]'::jsonb)
      FROM jsonb_array_elements_text(r.permissions || v.extra::jsonb) AS p
    ),
    updated_at = now()
FROM (
  VALUES
    ('admin', '["helpdesk:requests:read","helpdesk:requests:update","helpdesk:announcements:read","helpdesk:announcements:create","helpdesk:announcements:update","helpdesk:announcements:delete"]')
) AS v(key, extra)
WHERE r.key = v.key AND r.is_system = true;
