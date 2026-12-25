-- Amounts of leave are integers in thousandths of a day.
CREATE TABLE IF NOT EXISTS hr_leave_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  weekly_off jsonb NOT NULL DEFAULT '[0]',
  year_start_month integer NOT NULL DEFAULT 4 CHECK (year_start_month BETWEEN 1 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hr_holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date date NOT NULL,
  name varchar(128) NOT NULL,
  is_optional boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS leave_holidays_date_uq ON hr_holidays (holiday_date);
CREATE TABLE IF NOT EXISTS hr_leave_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  is_paid boolean NOT NULL DEFAULT true,
  allow_negative boolean NOT NULL DEFAULT false,
  count_non_working boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS leave_types_name_uq ON hr_leave_types (lower(name));
CREATE TABLE IF NOT EXISTS hr_leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  leave_type_id uuid NOT NULL REFERENCES hr_leave_types (id),
  from_date date NOT NULL,
  to_date date NOT NULL CHECK (to_date >= from_date),
  units integer NOT NULL CHECK (units > 0),
  leave_year integer NOT NULL,
  reason varchar(500),
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','cancelled')),
  decided_by uuid,
  decided_at timestamptz,
  decision_note varchar(500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_leave_requests_employee ON hr_leave_requests (employee_id, from_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_status ON hr_leave_requests (status, from_date);
-- Append-only: a balance is the sum of its entries.
CREATE TABLE IF NOT EXISTS hr_leave_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  leave_type_id uuid NOT NULL REFERENCES hr_leave_types (id),
  leave_year integer NOT NULL,
  units integer NOT NULL CHECK (units <> 0),
  kind varchar(16) NOT NULL
    CHECK (kind IN ('allocation','accrual','carry_forward','expiry','encashment','taken','reversal')),
  -- Set by jobs (for example 2026-04): the same period is never posted twice.
  period_key varchar(16),
  request_id uuid REFERENCES hr_leave_requests (id),
  note varchar(500),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_leave_entries_balance ON hr_leave_entries (employee_id, leave_year, leave_type_id);
CREATE UNIQUE INDEX IF NOT EXISTS hr_leave_entries_period_uq
  ON hr_leave_entries (employee_id, leave_type_id, kind, period_key) WHERE period_key IS NOT NULL;
