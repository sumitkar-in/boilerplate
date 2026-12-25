-- Optional (restricted) holidays: each person may take some of them a year, with approval.
ALTER TABLE hr_leave_settings ADD COLUMN IF NOT EXISTS optional_holiday_quota integer NOT NULL DEFAULT 2;
CREATE TABLE IF NOT EXISTS hr_holiday_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  holiday_id uuid NOT NULL,
  -- Kept with the claim, so removing the holiday later does not rewrite a day already given.
  holiday_date date NOT NULL,
  name varchar(128) NOT NULL,
  leave_year integer NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_holiday_claims_live ON hr_holiday_claims (employee_id, holiday_date)
  WHERE status IN ('pending','approved');
