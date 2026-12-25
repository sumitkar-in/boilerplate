-- Incentives, commission and bonus paid out, each a one-off earning entered for a month.
ALTER TABLE pr_adjustments ALTER COLUMN kind TYPE varchar(10);
ALTER TABLE pr_adjustments DROP CONSTRAINT IF EXISTS pr_adjustments_kind_check;
ALTER TABLE pr_adjustments ADD CONSTRAINT pr_adjustments_kind_check
  CHECK (kind IN ('arrear','reimbursement','recovery','incentive','commission','bonus'));
