-- Who is reminded of statutory deposit dates, and how many days ahead.
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS compliance_alert_emails jsonb NOT NULL DEFAULT '[]';
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS compliance_alert_days integer NOT NULL DEFAULT 7;

-- One reminder for each deposit and month.
CREATE TABLE IF NOT EXISTS pr_compliance_reminders (
  code varchar(8) NOT NULL,
  month char(7) NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code, month)
);
