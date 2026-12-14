-- Reimbursements: an amount repaid to an employee for expenses they met, paid in a month's run like an arrear
-- but never taxed. An off-cycle payment is a supplementary run carrying only such adjustments.
ALTER TABLE pr_adjustments ALTER COLUMN kind TYPE varchar(16);
ALTER TABLE pr_adjustments DROP CONSTRAINT IF EXISTS pr_adjustments_kind_check;
ALTER TABLE pr_adjustments
  ADD CONSTRAINT pr_adjustments_kind_check CHECK (kind IN ('arrear','reimbursement','recovery'));
