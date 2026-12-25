CREATE TABLE IF NOT EXISTS retail_saved_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  definition jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_retail_saved_reports_name
  ON retail_saved_reports (lower(name));
