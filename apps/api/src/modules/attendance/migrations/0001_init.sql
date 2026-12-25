-- Shifts and who works them.
CREATE TABLE IF NOT EXISTS hr_shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  -- [{"start": minutes, "end": minutes}] from midnight of the work date; an end past 1440 crosses midnight.
  segments jsonb NOT NULL,
  break_minutes integer NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
  grace_in_minutes integer NOT NULL DEFAULT 0 CHECK (grace_in_minutes >= 0),
  grace_out_minutes integer NOT NULL DEFAULT 0 CHECK (grace_out_minutes >= 0),
  full_day_minutes integer NOT NULL CHECK (full_day_minutes > 0),
  half_day_minutes integer NOT NULL CHECK (half_day_minutes > 0),
  -- Minutes past the full day before overtime counts; empty means no overtime.
  overtime_after_minutes integer CHECK (overtime_after_minutes >= 0),
  -- A flexible shift has a window but no late arrival or early departure.
  is_flexible boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (half_day_minutes <= full_day_minutes)
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_shifts_name_uq ON hr_shifts (lower(name));

CREATE TABLE IF NOT EXISTS hr_shift_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id uuid NOT NULL REFERENCES hr_shifts (id),
  target_type varchar(12) NOT NULL CHECK (target_type IN ('employee','department','branch','default')),
  target_id uuid,
  from_date date NOT NULL,
  to_date date,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((target_type = 'default') = (target_id IS NULL)),
  CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_shift_assignments_start_uq
  ON hr_shift_assignments (target_type, coalesce(target_id, '00000000-0000-0000-0000-000000000000'::uuid), from_date);
