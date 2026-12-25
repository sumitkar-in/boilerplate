ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS allowed_ips jsonb NOT NULL DEFAULT '[]';
-- Location is captured only when the company turns it on, and then only from people who agreed.
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS location_capture boolean NOT NULL DEFAULT false;
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS geofence_required boolean NOT NULL DEFAULT false;
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS location_retention_days integer NOT NULL DEFAULT 90
  CHECK (location_retention_days BETWEEN 1 AND 3650);
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS code_seconds integer NOT NULL DEFAULT 60
  CHECK (code_seconds BETWEEN 15 AND 3600);
-- Signs the rotating punch code; never returned by the API.
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS code_secret varchar(64);

CREATE TABLE IF NOT EXISTS hr_geofences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  latitude numeric(9,6) NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  radius_metres integer NOT NULL CHECK (radius_metres > 0),
  is_active boolean NOT NULL DEFAULT true
);

-- Apart from the punch so it can be purged without touching the record of the punch.
CREATE TABLE IF NOT EXISTS hr_punch_locations (
  punch_id uuid PRIMARY KEY,
  latitude numeric(9,6) NOT NULL,
  longitude numeric(9,6) NOT NULL,
  geofence_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_punch_locations_created_idx ON hr_punch_locations (created_at);

CREATE TABLE IF NOT EXISTS hr_location_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  given_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_location_consents_live_uq ON hr_location_consents (employee_id) WHERE withdrawn_at IS NULL;
