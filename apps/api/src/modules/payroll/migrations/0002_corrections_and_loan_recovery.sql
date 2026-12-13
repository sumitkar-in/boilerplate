-- Supplementary (correction) runs and automatic recovery of employee loans from salary.

ALTER TABLE pr_settings
  -- Where loan instalments withheld from pay are booked until the loan repayment clears them.
  ADD COLUMN IF NOT EXISTS loan_recovery_ledger_id uuid;

-- One row per loan instalment withheld in a run. It is repaid through the loans module once the run is approved;
-- `applied_at` stays empty until that succeeds, so a failed repayment can be retried and a run cannot be locked early.
CREATE TABLE IF NOT EXISTS pr_loan_recoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES pr_runs (id),
  payslip_id uuid NOT NULL REFERENCES pr_payslips (id) ON DELETE CASCADE,
  employee_id uuid NOT NULL,
  loan_account_id uuid NOT NULL,
  loan_account_no varchar(64) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  applied_at timestamptz,
  UNIQUE (run_id, loan_account_id)
);
CREATE INDEX IF NOT EXISTS idx_pr_loan_recoveries_run ON pr_loan_recoveries (run_id);
