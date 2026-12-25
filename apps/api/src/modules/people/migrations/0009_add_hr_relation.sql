CREATE TABLE IF NOT EXISTS hr_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  name varchar(255) NOT NULL,
  relationship varchar(16) NOT NULL,
  phone varchar(32),
  date_of_birth date,
  is_emergency_contact boolean NOT NULL DEFAULT false,
  is_dependent boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_relations_employee ON hr_relations (employee_id);
