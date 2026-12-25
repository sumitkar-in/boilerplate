ALTER TABLE hr_attendance_summaries ADD COLUMN IF NOT EXISTS untracked_days integer NOT NULL DEFAULT 0;
