-- Full time or part time is separate from the employment type: a contractor can be either.
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS work_time varchar(12) NOT NULL DEFAULT 'full_time'
  CHECK (work_time IN ('full_time','part_time'));
-- History also records transfers, promotions and direct edits, with what changed.
ALTER TABLE hr_employment_history ALTER COLUMN event TYPE varchar(12);
ALTER TABLE hr_employment_history DROP CONSTRAINT IF EXISTS hr_employment_history_event_check;
ALTER TABLE hr_employment_history ADD CONSTRAINT hr_employment_history_event_check
  CHECK (event IN ('join','leave','rehire','transfer','promotion','change'));
ALTER TABLE hr_employment_history ADD COLUMN IF NOT EXISTS changes jsonb;
CREATE TABLE IF NOT EXISTS hr_job_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(12) NOT NULL CHECK (kind IN ('transfer','promotion')),
  effective_date date NOT NULL,
  reason varchar(500),
  changes jsonb NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','applied','cancelled')),
  applied_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_job_changes_employee ON hr_job_changes (employee_id);
CREATE INDEX IF NOT EXISTS idx_hr_job_changes_due ON hr_job_changes (effective_date) WHERE status = 'pending';
CREATE TABLE IF NOT EXISTS hr_suspensions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  from_date date NOT NULL,
  to_date date,
  reason varchar(500) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS idx_hr_suspensions_employee ON hr_suspensions (employee_id);
