-- What the counter does when a credit sale would pass the customer's limit.
ALTER TABLE retail_settings ADD COLUMN credit_limit_action varchar(8) NOT NULL DEFAULT 'warn'
  CHECK (credit_limit_action IN ('warn', 'block'));
