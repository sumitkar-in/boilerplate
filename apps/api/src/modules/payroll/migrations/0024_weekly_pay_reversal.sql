-- A week paid by mistake is reversed and kept; a paid week goes into one bank file.
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS payment_batch_id uuid;
-- Where the money left from, so a bank file never holds wages handed over in cash.
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS paid_ledger_id uuid;
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS reversed_by uuid;
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS reversed_at timestamptz;
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS reversal_voucher_id uuid;
ALTER TABLE pr_weekly_pay ADD COLUMN IF NOT EXISTS reversal_reason varchar(500);
ALTER TABLE pr_weekly_pay DROP CONSTRAINT IF EXISTS pr_weekly_pay_employee_id_week_start_month_key;
CREATE UNIQUE INDEX IF NOT EXISTS pr_weekly_pay_live
  ON pr_weekly_pay (employee_id, week_start, month) WHERE status <> 'reversed';
ALTER TABLE pr_adjustments ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
