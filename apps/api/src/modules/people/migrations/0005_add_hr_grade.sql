CREATE TABLE IF NOT EXISTS hr_grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  level integer NOT NULL CHECK (level >= 1),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_grades_name_uq ON hr_grades (lower(name));
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS grade_id uuid REFERENCES hr_grades (id);
CREATE INDEX IF NOT EXISTS idx_hr_profiles_grade_id ON hr_profiles (grade_id);
