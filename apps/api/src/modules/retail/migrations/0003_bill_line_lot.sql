-- The lot a tracked item was sold from.
ALTER TABLE retail_bill_lines ADD COLUMN IF NOT EXISTS lot_id uuid;
