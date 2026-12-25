-- Corrections to punches, and days worked away from the usual place. Applied only once approved.
CREATE TABLE IF NOT EXISTS hr_attendance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('regularisation','on_duty','work_from_home','outdoor')),
  from_date date NOT NULL,
  to_date date NOT NULL,
  -- The times a regularisation asks to add.
  in_at timestamptz,
  out_at timestamptz,
  reason varchar(500) NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS hr_attendance_requests_employee_idx ON hr_attendance_requests (employee_id, from_date);
ALTER TABLE hr_attendance_days ADD COLUMN IF NOT EXISTS duty varchar(16);
