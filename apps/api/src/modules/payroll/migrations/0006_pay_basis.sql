-- Monthly salary, or a rate per day or per hour worked.
ALTER TABLE pr_assignments ADD COLUMN IF NOT EXISTS pay_basis varchar(7) NOT NULL DEFAULT 'monthly'
  CHECK (pay_basis IN ('monthly','daily','hourly'));
