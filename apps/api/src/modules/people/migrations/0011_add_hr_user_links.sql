CREATE TABLE IF NOT EXISTS hr_user_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  user_id uuid NOT NULL,
  linked_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_user_links_employee_uq ON hr_user_links (employee_id);
CREATE UNIQUE INDEX IF NOT EXISTS hr_user_links_user_uq ON hr_user_links (user_id);
