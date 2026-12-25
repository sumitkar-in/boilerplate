ALTER TABLE retail_payment_modes ADD COLUMN kind varchar(16) NOT NULL DEFAULT 'other'
  CHECK (kind IN ('cash', 'card', 'upi', 'bank', 'gateway', 'other'));
ALTER TABLE retail_payment_modes ADD COLUMN upi_vpa varchar(100);
ALTER TABLE retail_payment_modes ADD COLUMN upi_payee_name varchar(100);
UPDATE retail_payment_modes SET kind = 'cash' WHERE lower(code) = 'cash';
UPDATE retail_payment_modes SET kind = 'card' WHERE lower(code) = 'card';
UPDATE retail_payment_modes SET kind = 'upi' WHERE lower(code) = 'upi';
ALTER TABLE retail_bill_payments ADD COLUMN reference varchar(64);
ALTER TABLE retail_return_payments ADD COLUMN reference varchar(64);
ALTER TABLE retail_advances ADD COLUMN reference varchar(64);
