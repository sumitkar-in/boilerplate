-- Billing without stock: a tenant may let the counter sell more than is on hand. The part not in stock is billed
-- but no stock moves for it (and no cost is booked); the bill line records how much was not issued.
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS allow_without_stock boolean NOT NULL DEFAULT false;
ALTER TABLE retail_bill_lines ADD COLUMN IF NOT EXISTS unissued_quantity varchar(32) NOT NULL DEFAULT '0';
