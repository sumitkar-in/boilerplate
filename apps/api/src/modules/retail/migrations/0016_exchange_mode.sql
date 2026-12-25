ALTER TABLE retail_payment_modes DROP CONSTRAINT IF EXISTS retail_payment_modes_kind_check;
ALTER TABLE retail_payment_modes ADD CONSTRAINT retail_payment_modes_kind_check
  CHECK (kind IN ('cash', 'card', 'upi', 'bank', 'gateway', 'other', 'exchange'));
