ALTER TABLE retail_payment_links ADD COLUMN is_live boolean NOT NULL DEFAULT false;
ALTER TABLE retail_payment_links ADD COLUMN expires_at timestamptz;
ALTER TABLE retail_payment_links ADD COLUMN last_checked_at timestamptz;
ALTER TABLE retail_payment_links DROP CONSTRAINT IF EXISTS retail_payment_links_status_check;
ALTER TABLE retail_payment_links ADD CONSTRAINT retail_payment_links_status_check CHECK (status IN
  ('creating', 'unknown', 'pending', 'paid', 'posted', 'mismatch', 'expired', 'cancelled', 'failed', 'test'));
ALTER TABLE retail_settings ADD COLUMN cash_movement_ledger_id uuid;
