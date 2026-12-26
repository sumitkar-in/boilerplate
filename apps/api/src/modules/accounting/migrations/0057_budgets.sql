-- Budgets (BUD-1) with versions, and cost centre split templates (CC-1).
CREATE TABLE IF NOT EXISTS ac_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  fiscal_year_start date NOT NULL,
  version integer NOT NULL DEFAULT 1,
  status varchar(12) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'approved', 'superseded')),
  alert_percent integer NOT NULL DEFAULT 100 CHECK (alert_percent > 0),
  created_by uuid NOT NULL,
  approved_by uuid CHECK (approved_by <> created_by),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, fiscal_year_start, version)
);
CREATE TABLE IF NOT EXISTS ac_budget_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES ac_budgets(id) ON DELETE CASCADE,
  ledger_id uuid NOT NULL REFERENCES ac_ledgers(id),
  cost_centre_id uuid REFERENCES ac_cost_centres(id),
  branch_id uuid,
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS ac_budget_lines_budget ON ac_budget_lines (budget_id);
CREATE TABLE IF NOT EXISTS ac_cost_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE,
  shares jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
