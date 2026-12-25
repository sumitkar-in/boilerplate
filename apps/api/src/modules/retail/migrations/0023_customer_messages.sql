-- Emails to customers (12.1, 12.2, 12.5, 12.9). All off until the tenant turns them on.
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS customer_due_alert_days integer;
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS customer_overdue_every_days integer;
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS customer_receipts_since date;
CREATE TABLE IF NOT EXISTS retail_customer_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(8) NOT NULL CHECK (kind IN ('due', 'overdue', 'receipt')),
  -- The bill, the customer or the receipt line this was about.
  ref varchar(80) NOT NULL,
  party_id uuid NOT NULL,
  sent_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, ref, sent_on)
);
