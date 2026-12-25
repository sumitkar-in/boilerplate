ALTER TABLE hr_leave_settings ADD COLUMN IF NOT EXISTS day_minutes integer NOT NULL DEFAULT 480
  CHECK (day_minutes BETWEEN 60 AND 1440);
ALTER TABLE hr_leave_types ADD COLUMN IF NOT EXISTS allow_hours boolean NOT NULL DEFAULT false;
ALTER TABLE hr_leave_types ADD COLUMN IF NOT EXISTS is_comp_off boolean NOT NULL DEFAULT false;
-- Time off earned by working on a day that was not a working day.
CREATE TABLE IF NOT EXISTS hr_comp_offs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  leave_type_id uuid NOT NULL REFERENCES hr_leave_types (id),
  worked_on date NOT NULL,
  units integer NOT NULL CHECK (units > 0),
  reason varchar(500),
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_comp_offs_day_uq ON hr_comp_offs (employee_id, worked_on) WHERE status <> 'rejected';
