-- Wages paid week by week on account, taken back by the month's run (ADR 0133).
ALTER TABLE pr_assignments ADD COLUMN IF NOT EXISTS pay_frequency varchar(7) NOT NULL DEFAULT 'monthly';
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS weekly_pay_percent integer NOT NULL DEFAULT 80;

CREATE TABLE IF NOT EXISTS pr_weekly_pay (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  week_start date NOT NULL,
  month char(7) NOT NULL,
  from_date date NOT NULL,
  to_date date NOT NULL,
  days numeric(6,2) NOT NULL,
  earned_minor bigint NOT NULL,
  amount_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  status varchar(8) NOT NULL DEFAULT 'prepared',
  prepared_by uuid,
  paid_by uuid,
  paid_at timestamptz,
  voucher_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, week_start, month)
);
