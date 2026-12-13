-- Multiple entry and exit (ADR 0105): one row per stint of employment. An employee keeps one profile and one
-- employee code across stints; `hr_profiles.joining_date` and `leaving_date` mirror the latest stint.

CREATE TABLE IF NOT EXISTS hr_stints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  joined_on date NOT NULL,
  left_on date,
  leave_reason varchar(500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hr_stints_dates CHECK (left_on IS NULL OR left_on > joined_on)
);
CREATE INDEX IF NOT EXISTS idx_hr_stints_employee ON hr_stints (employee_id, joined_on);
-- At most one open stint per employee.
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_stints_open ON hr_stints (employee_id) WHERE left_on IS NULL;

-- Profiles made before stints existed get their one stint.
INSERT INTO hr_stints (employee_id, joined_on, left_on)
SELECT p.employee_id, p.joining_date, p.leaving_date
FROM hr_profiles p
WHERE NOT EXISTS (SELECT 1 FROM hr_stints s WHERE s.employee_id = p.employee_id);
