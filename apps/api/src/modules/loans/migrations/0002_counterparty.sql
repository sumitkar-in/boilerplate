-- Loans run both ways: we borrow from banks and the market, and we lend to employees. An employee loan is linked to
-- the employee so Payroll can recover instalments from salary.
ALTER TABLE ln_accounts
  ADD COLUMN IF NOT EXISTS counterparty_type varchar(8) NOT NULL DEFAULT 'other'
    CHECK (counterparty_type IN ('bank','market','employee','other')),
  ADD COLUMN IF NOT EXISTS employee_id uuid;
ALTER TABLE ln_accounts
  ADD CONSTRAINT ln_accounts_employee_link CHECK (
    (counterparty_type = 'employee') = (employee_id IS NOT NULL));
CREATE INDEX IF NOT EXISTS idx_ln_accounts_employee ON ln_accounts (employee_id) WHERE employee_id IS NOT NULL;
