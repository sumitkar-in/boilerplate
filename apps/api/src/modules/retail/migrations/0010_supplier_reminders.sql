ALTER TABLE retail_settings ADD COLUMN supplier_reminders boolean NOT NULL DEFAULT false;
ALTER TABLE retail_settings ADD COLUMN supplier_reminder_recipients text NOT NULL DEFAULT '';
ALTER TABLE retail_settings ADD COLUMN supplier_reminder_days integer NOT NULL DEFAULT 3
  CHECK (supplier_reminder_days >= 0);
-- One row per supplier bill already reported, so it is mailed once.
CREATE TABLE IF NOT EXISTS retail_supplier_reminders (
  bill_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
