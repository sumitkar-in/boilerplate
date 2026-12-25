-- Days paid to a daily-wage worker and hours paid to an hourly one, frozen with the month.
ALTER TABLE hr_attendance_summaries
  ADD COLUMN IF NOT EXISTS paid_day_units integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS regular_minutes integer NOT NULL DEFAULT 0;
