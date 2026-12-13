-- People core (ADR 0105): the HR profile of an employee, identifiers and bank details (PII), append-only employment
-- and payroll-status histories, and dated rule data. `employee_id` points at `employees` without a foreign key:
-- People validates it through the exported EmployeesService.

CREATE TABLE IF NOT EXISTS hr_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Employee code format; the defaults are declared here, once.
  code_prefix varchar(16) NOT NULL DEFAULT 'EMP-',
  code_padding integer NOT NULL DEFAULT 4 CHECK (code_padding BETWEEN 0 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hr_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  employee_code varchar(32) NOT NULL,
  type varchar(16) NOT NULL DEFAULT 'permanent'
    CHECK (type IN ('permanent','contract','intern','consultant')),
  designation varchar(255),
  branch_id uuid, -- no foreign key (ADR 0091): validated through BranchesService
  joining_date date NOT NULL,
  leaving_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hr_profiles_dates CHECK (leaving_date IS NULL OR leaving_date > joining_date),
  CONSTRAINT hr_profiles_leaving_inactive CHECK (leaving_date IS NULL OR NOT is_active)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_profiles_employee ON hr_profiles (employee_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_profiles_code ON hr_profiles (lower(employee_code));
CREATE INDEX IF NOT EXISTS idx_hr_profiles_joining ON hr_profiles (joining_date);

-- PII: stored normalised, shown masked, readable only with people:identifiers:read.
CREATE TABLE IF NOT EXISTS hr_identifiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL
    CHECK (kind IN ('tax_id','national_id','provident_fund','insurance','bank_account','bank_code')),
  value varchar(64) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_hr_identifiers_kind_value ON hr_identifiers (kind, value);

-- Append-only: a join, a leave or a rehire.
CREATE TABLE IF NOT EXISTS hr_employment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  event varchar(8) NOT NULL CHECK (event IN ('join','leave','rehire')),
  event_date date NOT NULL,
  -- On a rehire, the earlier employee record found through the tax id.
  linked_employee_id uuid,
  remarks varchar(500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_history_employee ON hr_employment_history (employee_id, event_date);

-- Append-only: whether an employee is on payroll from a month on; Payroll reads this through PeopleService.
CREATE TABLE IF NOT EXISTS hr_payroll_status (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  status varchar(12) NOT NULL CHECK (status IN ('payroll','non_payroll')),
  effective_month char(7) NOT NULL CHECK (effective_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  remarks varchar(500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, effective_month)
);

-- Dated rule data: identifier format patterns and statutory thresholds. Presets are planning defaults.
CREATE TABLE IF NOT EXISTS hr_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(16) NOT NULL CHECK (kind IN ('format','threshold')),
  key varchar(64) NOT NULL,
  value jsonb NOT NULL,
  effective_from date NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  source varchar(255),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, key, effective_from)
);
