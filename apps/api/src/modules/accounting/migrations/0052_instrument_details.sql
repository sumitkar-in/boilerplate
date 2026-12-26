-- Cheque or other instrument on a payment or receipt.
ALTER TABLE ac_vouchers ADD COLUMN IF NOT EXISTS instrument_no varchar(32);
ALTER TABLE ac_vouchers ADD COLUMN IF NOT EXISTS instrument_date date;
