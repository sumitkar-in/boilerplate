-- Who made the sale, for commission. No foreign key: employees belong to their own module.
ALTER TABLE retail_bills ADD COLUMN IF NOT EXISTS salesperson_id uuid;
