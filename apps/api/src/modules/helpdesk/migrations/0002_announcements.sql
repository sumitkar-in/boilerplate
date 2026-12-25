CREATE TABLE IF NOT EXISTS hr_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(200) NOT NULL,
  body text NOT NULL,
  publish_on date NOT NULL,
  expire_on date,
  branch_id uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_announcements_publish ON hr_announcements (publish_on DESC);
