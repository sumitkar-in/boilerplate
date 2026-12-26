CREATE TABLE IF NOT EXISTS ac_report_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  resource varchar(32) NOT NULL,
  frequency varchar(8) NOT NULL CHECK (frequency IN ('daily','weekly','monthly')),
  format varchar(4) NOT NULL CHECK (format IN ('csv','xlsx','pdf')),
  sent_to date,
  last_error varchar(200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, resource)
);
