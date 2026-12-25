-- How much of each day's leave is unpaid, so the month summary needs nothing but the days.
ALTER TABLE hr_attendance_days ADD COLUMN IF NOT EXISTS unpaid_leave_units integer NOT NULL DEFAULT 0;
