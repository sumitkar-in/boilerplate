-- Where field staff say they are, only when they press the button on a day of approved outdoor duty.
CREATE TABLE IF NOT EXISTS hr_field_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  note varchar(255)
);
CREATE INDEX IF NOT EXISTS idx_hr_field_checkins ON hr_field_checkins (employee_id, checked_at);
CREATE INDEX IF NOT EXISTS idx_hr_field_checkins_at ON hr_field_checkins (checked_at);
