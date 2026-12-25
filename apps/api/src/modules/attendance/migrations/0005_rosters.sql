-- A repeating cycle of shifts; a null entry is a day off.
CREATE TABLE IF NOT EXISTS hr_shift_rotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  pattern jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_shift_rotations_name_uq ON hr_shift_rotations (lower(name));
-- One person's plan for one date; it wins over any assignment. No shift means a day off.
CREATE TABLE IF NOT EXISTS hr_roster_days (
  employee_id uuid NOT NULL,
  work_date date NOT NULL,
  shift_id uuid REFERENCES hr_shifts (id),
  PRIMARY KEY (employee_id, work_date)
);
CREATE INDEX IF NOT EXISTS hr_roster_days_date_idx ON hr_roster_days (work_date);
ALTER TABLE hr_shifts ADD COLUMN IF NOT EXISTS min_staff integer NOT NULL DEFAULT 0 CHECK (min_staff >= 0);
ALTER TABLE hr_attendance_requests ADD COLUMN IF NOT EXISTS shift_id uuid;
ALTER TABLE hr_attendance_requests ADD COLUMN IF NOT EXISTS with_employee_id uuid;
ALTER TABLE hr_attendance_requests ADD COLUMN IF NOT EXISTS with_shift_id uuid;
ALTER TABLE hr_attendance_requests DROP CONSTRAINT IF EXISTS hr_attendance_requests_kind_check;
ALTER TABLE hr_attendance_requests ADD CONSTRAINT hr_attendance_requests_kind_check
  CHECK (kind IN ('regularisation','on_duty','work_from_home','outdoor','shift_change','shift_swap'));
