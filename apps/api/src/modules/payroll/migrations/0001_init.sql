-- Payroll (ADR 0106): components with formulas, structures, append-only assignments, dated rule packs, runs with a
-- rule snapshot, payslips and their lines, and arrear or recovery adjustments. Money is bigint minor units.

CREATE TABLE IF NOT EXISTS pr_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- The one rounding point of a component amount; the default is declared here, once.
  rounding_mode varchar(12) NOT NULL DEFAULT 'HALF_UP'
    CHECK (rounding_mode IN ('HALF_UP','HALF_EVEN','HALF_DOWN','UP','DOWN')),
  tds_regime varchar(3) NOT NULL DEFAULT 'new' CHECK (tds_regime IN ('new','old')),
  -- Month (1 to 12) the financial year starts in.
  fy_start_month integer NOT NULL DEFAULT 4 CHECK (fy_start_month BETWEEN 1 AND 12),
  rule_pack varchar(32) NOT NULL DEFAULT 'india',
  -- State whose professional tax slabs apply unless an assignment names another (rule key `pt.<state>`).
  pt_state varchar(8) NOT NULL DEFAULT 'WB',
  -- The person who prepares a run cannot approve it while this is on.
  separate_approver boolean NOT NULL DEFAULT true,
  -- Where the net pay owed to employees is booked.
  net_payable_ledger_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pr_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL CHECK (code ~ '^[A-Za-z_][A-Za-z0-9_]*$'),
  name varchar(255) NOT NULL,
  kind varchar(10) NOT NULL CHECK (kind IN ('earning','deduction','employer')),
  calc varchar(10) NOT NULL CHECK (calc IN ('fixed','formula','statutory')),
  formula varchar(500),
  statutory varchar(16),
  tags text[] NOT NULL DEFAULT '{}',
  taxable boolean NOT NULL DEFAULT false,
  counts_in_gross boolean NOT NULL DEFAULT false,
  prorate boolean NOT NULL DEFAULT true,
  -- Ledgers the run posts to (validated by Accounting when posted).
  expense_ledger_id uuid,
  payable_ledger_id uuid,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pr_components_calc_data CHECK (
    (calc = 'formula' AND formula IS NOT NULL) OR
    (calc = 'statutory' AND statutory IS NOT NULL) OR calc = 'fixed')
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_components_code ON pr_components (lower(code));

CREATE TABLE IF NOT EXISTS pr_structures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_structures_code ON pr_structures (lower(code));

CREATE TABLE IF NOT EXISTS pr_structure_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  structure_id uuid NOT NULL REFERENCES pr_structures (id),
  component_id uuid NOT NULL REFERENCES pr_components (id),
  UNIQUE (structure_id, component_id)
);

-- Append-only: a revision is a new row with a later effective date.
CREATE TABLE IF NOT EXISTS pr_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  structure_id uuid NOT NULL REFERENCES pr_structures (id),
  effective_from date NOT NULL,
  previous_id uuid REFERENCES pr_assignments (id),
  -- Change in the monthly fixed earnings against the previous assignment (the increase, or a cut when negative).
  increase_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  tds_regime varchar(3) CHECK (tds_regime IN ('new','old')),
  pt_state varchar(8),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, effective_from)
);
CREATE INDEX IF NOT EXISTS idx_pr_assignments_employee ON pr_assignments (employee_id, effective_from);

CREATE TABLE IF NOT EXISTS pr_assignment_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES pr_assignments (id),
  component_id uuid NOT NULL REFERENCES pr_components (id),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  currency char(3) NOT NULL,
  UNIQUE (assignment_id, component_id)
);

-- Dated rule data: statutory parameters. Presets are planning defaults.
CREATE TABLE IF NOT EXISTS pr_rule_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pack varchar(32) NOT NULL,
  key varchar(32) NOT NULL,
  value jsonb NOT NULL,
  effective_from date NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  source varchar(255),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pack, key, effective_from)
);

CREATE TABLE IF NOT EXISTS pr_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month char(7) NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  kind varchar(13) NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular','supplementary')),
  supplements_run_id uuid REFERENCES pr_runs (id),
  status varchar(8) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','locked')),
  currency char(3) NOT NULL,
  rounding_mode varchar(12) NOT NULL,
  -- The rules the run used, so it can be reproduced and audited.
  rule_snapshot jsonb NOT NULL DEFAULT '{}',
  total_gross_minor bigint NOT NULL DEFAULT 0,
  total_net_minor bigint NOT NULL DEFAULT 0,
  total_employer_minor bigint NOT NULL DEFAULT 0,
  prepared_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  locked_at timestamptz,
  voucher_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One regular run per month.
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_runs_regular_month ON pr_runs (month) WHERE kind = 'regular';

CREATE TABLE IF NOT EXISTS pr_payslips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES pr_runs (id),
  employee_id uuid NOT NULL,
  -- Kept as they were on the run, so a payslip never changes when a person is renamed.
  employee_code varchar(32) NOT NULL DEFAULT '',
  employee_name varchar(255) NOT NULL DEFAULT '',
  currency char(3) NOT NULL,
  unpaid_days integer NOT NULL DEFAULT 0 CHECK (unpaid_days >= 0),
  active_days integer NOT NULL DEFAULT 0,
  payable_days integer NOT NULL DEFAULT 0,
  gross_minor bigint NOT NULL DEFAULT 0,
  deductions_minor bigint NOT NULL DEFAULT 0,
  employer_minor bigint NOT NULL DEFAULT 0,
  net_minor bigint NOT NULL DEFAULT 0,
  taxable_minor bigint NOT NULL DEFAULT 0,
  tds_minor bigint NOT NULL DEFAULT 0,
  warnings jsonb NOT NULL DEFAULT '[]',
  UNIQUE (run_id, employee_id)
);

CREATE TABLE IF NOT EXISTS pr_run_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payslip_id uuid NOT NULL REFERENCES pr_payslips (id) ON DELETE CASCADE,
  component_code varchar(32) NOT NULL,
  component_name varchar(255) NOT NULL,
  kind varchar(10) NOT NULL,
  amount_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  expense_ledger_id uuid,
  payable_ledger_id uuid
);
CREATE INDEX IF NOT EXISTS idx_pr_run_lines_payslip ON pr_run_lines (payslip_id);

-- An amount owed to or by an employee outside the regular components: back pay, or a loan or advance recovery.
CREATE TABLE IF NOT EXISTS pr_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('arrear','recovery')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  reason varchar(500) NOT NULL,
  -- The month it is paid or recovered in.
  month char(7) NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  taxable boolean NOT NULL DEFAULT true,
  expense_ledger_id uuid,
  payable_ledger_id uuid,
  applied_run_id uuid REFERENCES pr_runs (id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pr_adjustments_month ON pr_adjustments (month, employee_id);
