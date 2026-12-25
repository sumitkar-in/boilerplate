-- Overtime is paid only once it is asked for and approved; the locked month carries what payroll prices.
ALTER TABLE hr_attendance_requests DROP CONSTRAINT IF EXISTS hr_attendance_requests_kind_check;
ALTER TABLE hr_attendance_requests ADD CONSTRAINT hr_attendance_requests_kind_check
  CHECK (kind IN ('regularisation','on_duty','work_from_home','outdoor','shift_change','shift_swap','overtime'));
ALTER TABLE hr_attendance_requests ADD COLUMN IF NOT EXISTS minutes integer CHECK (minutes BETWEEN 1 AND 1440);

ALTER TABLE hr_attendance_summaries
  ADD COLUMN IF NOT EXISTS ot_working_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ot_weekly_off_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ot_holiday_minutes integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS worked_minutes integer NOT NULL DEFAULT 0,
  -- Days worked on each shift, for shift allowances.
  ADD COLUMN IF NOT EXISTS shift_days jsonb NOT NULL DEFAULT '{}';
