-- A return worth nothing (free goods) moves stock and posts no voucher.
ALTER TABLE retail_returns ALTER COLUMN voucher_id DROP NOT NULL;
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS purchase_variance_ledger_id uuid;
