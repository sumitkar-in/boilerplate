-- A saved report mailed to the person who asked for it (12.10).
CREATE TABLE IF NOT EXISTS retail_report_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES retail_saved_reports(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  frequency varchar(8) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  format varchar(4) NOT NULL CHECK (format IN ('csv', 'xlsx', 'pdf')),
  -- The end of the last period mailed, so a rerun sends nothing twice.
  sent_to date,
  last_error varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (report_id, user_id)
);
