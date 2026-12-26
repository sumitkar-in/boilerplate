-- Bad debt provision rates and overdue reminders (AR-2). No rates and no reminders until a tenant sets them.
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS provision_rates_bp integer[];
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS provision_expense_ledger_id uuid REFERENCES ac_ledgers(id);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS provision_ledger_id uuid REFERENCES ac_ledgers(id);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS reminder_days integer[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS ac_bill_reminders (
  bill_id uuid NOT NULL REFERENCES ac_bills(id),
  stage_days integer NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (bill_id, stage_days)
);
