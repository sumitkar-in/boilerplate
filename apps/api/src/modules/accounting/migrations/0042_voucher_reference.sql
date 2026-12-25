-- The business's own reference on a voucher, and how far back a voucher may be entered by hand (null: no limit).
ALTER TABLE ac_vouchers ADD COLUMN IF NOT EXISTS reference varchar(64);
CREATE INDEX IF NOT EXISTS ac_vouchers_reference_idx ON ac_vouchers (lower(reference)) WHERE reference IS NOT NULL;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS backdate_days integer CHECK (backdate_days >= 0);
