CREATE TABLE IF NOT EXISTS hr_designations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_designations_name_uq ON hr_designations (lower(name));
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS designation_id uuid REFERENCES hr_designations (id);
CREATE INDEX IF NOT EXISTS idx_hr_profiles_designation_id ON hr_profiles (designation_id);
