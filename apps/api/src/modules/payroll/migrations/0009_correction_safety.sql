-- Where each line came from, so a correction never has to guess it from the code: components and computed pay are
-- netted against what was already paid, one-off pay is not.
ALTER TABLE pr_run_lines ADD COLUMN IF NOT EXISTS source varchar(9) NOT NULL DEFAULT 'component'
  CHECK (source IN ('component','computed','one_off'));
UPDATE pr_run_lines SET source = 'one_off'
  WHERE component_code IN ('ARREAR','REIMBURSEMENT','RECOVERY','LOAN_RECOVERY') AND source = 'component';
ALTER TABLE pr_payslips
  ADD COLUMN IF NOT EXISTS one_off_taxable_minor bigint NOT NULL DEFAULT 0,
  -- What the payslip was worked out from, as it stood then.
  ADD COLUMN IF NOT EXISTS inputs jsonb NOT NULL DEFAULT '{}';
-- Leave already settled outside payroll is recorded here with no run.
ALTER TABLE pr_encashment_payments ALTER COLUMN run_id DROP NOT NULL;
ALTER TABLE pr_encashment_payments ADD COLUMN IF NOT EXISTS note varchar(500);
ALTER TABLE pr_encashment_payments ADD COLUMN IF NOT EXISTS created_by uuid;
