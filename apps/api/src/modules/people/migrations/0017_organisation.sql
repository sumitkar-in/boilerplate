-- Job roles and business units are masters like designations. A cost centre is Accounting's; only its id is kept.
CREATE TABLE IF NOT EXISTS hr_job_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_job_roles_name_uq ON hr_job_roles (lower(name));
CREATE TABLE IF NOT EXISTS hr_business_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_business_units_name_uq ON hr_business_units (lower(name));
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS job_role_id uuid REFERENCES hr_job_roles (id);
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS business_unit_id uuid REFERENCES hr_business_units (id);
ALTER TABLE hr_profiles ADD COLUMN IF NOT EXISTS cost_centre_id uuid; -- no foreign key: validated through Accounting
