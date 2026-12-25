-- One person's days frozen ahead of the month, up to the day they leave, so they can be settled. Their summary is
-- kept like a locked month's, and the month's own lock leaves it as it is.
CREATE TABLE IF NOT EXISTS hr_attendance_person_locks (
  employee_id uuid NOT NULL,
  month varchar(7) NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  up_to date NOT NULL,
  locked_by uuid NOT NULL,
  locked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (employee_id, month)
);
-- A person's summary can exist before the month is locked. Reopening a month removes its summaries itself.
ALTER TABLE hr_attendance_summaries DROP CONSTRAINT IF EXISTS hr_attendance_summaries_month_fkey;
