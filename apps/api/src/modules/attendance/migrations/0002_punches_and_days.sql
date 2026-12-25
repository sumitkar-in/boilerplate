CREATE TABLE IF NOT EXISTS hr_attendance_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Days before this are not judged; empty means attendance has not started.
  tracking_from date,
  -- How far before and after a shift a punch still belongs to it.
  window_before_minutes integer NOT NULL DEFAULT 240 CHECK (window_before_minutes BETWEEN 0 AND 720),
  window_after_minutes integer NOT NULL DEFAULT 360 CHECK (window_after_minutes BETWEEN 0 AND 720),
  -- A second punch within this many seconds is a double press and is refused.
  duplicate_seconds integer NOT NULL DEFAULT 60 CHECK (duplicate_seconds BETWEEN 0 AND 3600),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hr_punches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  punched_at timestamptz NOT NULL,
  source varchar(12) NOT NULL CHECK (source IN ('web','mobile','qr','device','manual','import','correction')),
  external_id varchar(120),
  note varchar(500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_punches_employee_idx ON hr_punches (employee_id, punched_at);
CREATE UNIQUE INDEX IF NOT EXISTS hr_punches_external_uq ON hr_punches (source, external_id) WHERE external_id IS NOT NULL;

-- A punch is a record of what happened. Corrections add punches; nothing is edited.
CREATE OR REPLACE FUNCTION hr_punches_are_final() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'attendance punches cannot be changed';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS hr_punches_immutable ON hr_punches;
CREATE TRIGGER hr_punches_immutable BEFORE UPDATE OR DELETE ON hr_punches
  FOR EACH ROW EXECUTE FUNCTION hr_punches_are_final();

-- Rebuilt from punches, shifts, holidays and leave; safe to recompute until the month is locked.
CREATE TABLE IF NOT EXISTS hr_attendance_days (
  employee_id uuid NOT NULL,
  work_date date NOT NULL,
  shift_id uuid,
  status varchar(16) NOT NULL,
  first_in timestamptz,
  last_out timestamptz,
  worked_minutes integer NOT NULL DEFAULT 0,
  break_minutes integer NOT NULL DEFAULT 0,
  late_minutes integer NOT NULL DEFAULT 0,
  early_minutes integer NOT NULL DEFAULT 0,
  overtime_minutes integer NOT NULL DEFAULT 0,
  -- Thousandths of the day.
  leave_units integer NOT NULL DEFAULT 0,
  absent_units integer NOT NULL DEFAULT 0,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, work_date)
);
CREATE INDEX IF NOT EXISTS hr_attendance_days_date_idx ON hr_attendance_days (work_date);
