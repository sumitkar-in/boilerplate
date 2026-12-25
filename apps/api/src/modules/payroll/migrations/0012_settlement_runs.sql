-- A full and final settlement is a run for one person who is leaving. One per employment stint, told apart by the
-- leaving date.
ALTER TABLE pr_runs DROP CONSTRAINT IF EXISTS pr_runs_kind_check;
ALTER TABLE pr_runs ADD CONSTRAINT pr_runs_kind_check CHECK (kind IN ('regular','supplementary','settlement'));
ALTER TABLE pr_runs ADD COLUMN IF NOT EXISTS employee_id uuid;
ALTER TABLE pr_runs ADD COLUMN IF NOT EXISTS leaving_date date;
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_runs_settlement ON pr_runs (employee_id, leaving_date) WHERE kind = 'settlement';

-- Principal not yet due that a settlement recovers as a prepayment.
ALTER TABLE pr_loan_recoveries ADD COLUMN IF NOT EXISTS prepay_minor bigint NOT NULL DEFAULT 0;
