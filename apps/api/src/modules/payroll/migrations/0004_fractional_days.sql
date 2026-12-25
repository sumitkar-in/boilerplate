-- Unpaid leave can be a half day or a few hours, so day counts are no longer whole.
ALTER TABLE pr_payslips ALTER COLUMN unpaid_days TYPE numeric(6,3);
ALTER TABLE pr_payslips ALTER COLUMN payable_days TYPE numeric(6,3);
