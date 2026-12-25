-- When the payslips were last worked out; a run older than the attendance lock must be prepared again.
ALTER TABLE pr_runs ADD COLUMN IF NOT EXISTS prepared_at timestamptz NOT NULL DEFAULT now();
