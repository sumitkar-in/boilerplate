-- A locked month: its days are never recomputed, and payroll pays from the summary taken at the lock.
CREATE TABLE IF NOT EXISTS hr_attendance_periods (
  month varchar(7) PRIMARY KEY CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  locked_by uuid NOT NULL,
  locked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS hr_attendance_summaries (
  month varchar(7) NOT NULL REFERENCES hr_attendance_periods (month) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  -- Thousandths of a day that are not paid: absence and unpaid leave.
  unpaid_units integer NOT NULL,
  overtime_minutes integer NOT NULL,
  present_days integer NOT NULL,
  PRIMARY KEY (month, employee_id)
);
-- Every lock and reopening, kept whatever happens to the period.
CREATE TABLE IF NOT EXISTS hr_attendance_period_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month varchar(7) NOT NULL,
  action varchar(8) NOT NULL CHECK (action IN ('lock','reopen')),
  reason varchar(500),
  actor_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
