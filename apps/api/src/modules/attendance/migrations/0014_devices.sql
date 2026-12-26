-- Terminals are off until the company turns them on (ADR 0118).
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS device_capture boolean NOT NULL DEFAULT false;
-- A terminal often reads the same person twice; reads this close to the one before are not counted.
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS duplicate_punch_seconds integer NOT NULL DEFAULT 60
  CHECK (duplicate_punch_seconds BETWEEN 0 AND 3600);

CREATE TABLE IF NOT EXISTS hr_attendance_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  serial varchar(40) NOT NULL UNIQUE,
  name varchar(120) NOT NULL,
  kind varchar(12) NOT NULL,
  branch_id uuid,
  -- The zone of the clock on the device; its log carries no offset.
  time_zone varchar(64) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Who a user or card number on a terminal means, from a date: numbers and cards get handed on.
CREATE TABLE IF NOT EXISTS hr_device_enrolments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid REFERENCES hr_attendance_devices(id),
  device_user varchar(40) NOT NULL,
  -- Empty releases the number: nobody holds it from that date.
  employee_id uuid,
  from_date date NOT NULL,
  consented_on date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (employee_id IS NULL OR consented_on IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_device_enrolments_uq ON hr_device_enrolments
  (coalesce(device_id, '00000000-0000-0000-0000-000000000000'::uuid), device_user, from_date);

-- Every read taken from a terminal. One that matches nobody waits here until the number is enrolled.
CREATE TABLE IF NOT EXISTS hr_device_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES hr_attendance_devices(id),
  device_user varchar(40) NOT NULL,
  punched_at timestamptz NOT NULL,
  local_date date NOT NULL,
  external_id varchar(120) NOT NULL UNIQUE,
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_device_reads_waiting_idx ON hr_device_reads (device_id, device_user) WHERE applied_at IS NULL;
