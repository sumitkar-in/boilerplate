-- Where someone studied and worked before, and what HR notes about them.
CREATE TABLE IF NOT EXISTS hr_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  qualification varchar(128) NOT NULL,
  institution varchar(255) NOT NULL,
  completed_year integer CHECK (completed_year BETWEEN 1900 AND 2200),
  grade varchar(32),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_qualifications_employee ON hr_qualifications (employee_id);
CREATE TABLE IF NOT EXISTS hr_experience (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  employer varchar(255) NOT NULL,
  title varchar(128) NOT NULL,
  from_date date NOT NULL,
  to_date date,
  summary varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS idx_hr_experience_employee ON hr_experience (employee_id);
CREATE TABLE IF NOT EXISTS hr_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  note varchar(2000) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_notes_employee ON hr_notes (employee_id);
