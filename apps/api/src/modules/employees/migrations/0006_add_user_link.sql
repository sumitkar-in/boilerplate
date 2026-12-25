-- Soft reference to core users (no FK across schemas). Existing rows stay unlinked until someone links them:
-- matching them by email here would hand a login access to another person's records.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS employees_user_id_uq ON employees (user_id) WHERE user_id IS NOT NULL;
