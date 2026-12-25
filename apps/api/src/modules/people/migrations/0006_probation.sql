ALTER TABLE hr_settings ADD COLUMN IF NOT EXISTS probation_months integer NOT NULL DEFAULT 6
  CHECK (probation_months BETWEEN 0 AND 36);
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS probation_end_date date;
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS confirmation_date date;
CREATE INDEX IF NOT EXISTS idx_hr_profiles_probation ON hr_profiles (probation_end_date)
  WHERE confirmation_date IS NULL;
