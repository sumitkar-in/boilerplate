-- Who is told when a shift is short of people, and how far ahead. No recipients means no alerts.
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS shortage_alert_emails jsonb NOT NULL DEFAULT '[]';
ALTER TABLE hr_attendance_settings ADD COLUMN IF NOT EXISTS shortage_alert_days integer NOT NULL DEFAULT 2;
-- One alert per shift and day, however often the sweep runs.
CREATE TABLE IF NOT EXISTS hr_shortage_alerts (
  shift_id uuid NOT NULL,
  work_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shift_id, work_date)
);
