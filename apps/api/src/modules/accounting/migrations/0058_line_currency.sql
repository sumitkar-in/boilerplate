-- Money rows name their currency. For databases that ran 0049 and 0057 before the column was there.
ALTER TABLE ac_payment_batch_lines ADD COLUMN IF NOT EXISTS currency char(3);
UPDATE ac_payment_batch_lines l SET currency = b.currency
  FROM ac_payment_batches b WHERE b.id = l.batch_id AND l.currency IS NULL;
ALTER TABLE ac_payment_batch_lines ALTER COLUMN currency SET NOT NULL;
ALTER TABLE ac_budget_lines ADD COLUMN IF NOT EXISTS currency char(3);
UPDATE ac_budget_lines SET currency = (SELECT base_currency FROM ac_settings) WHERE currency IS NULL;
ALTER TABLE ac_budget_lines ALTER COLUMN currency SET NOT NULL;
