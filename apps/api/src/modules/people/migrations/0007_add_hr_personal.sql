CREATE TABLE IF NOT EXISTS hr_personal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  date_of_birth date,
  gender varchar(16),
  marital_status varchar(16),
  personal_email varchar(320),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_personal_employee_uq ON hr_personal (employee_id);
