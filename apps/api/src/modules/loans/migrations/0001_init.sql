-- Loans, mortgages and deposits (ADR 0104): products, accounts, dated rate revisions, repayment schedules and an
-- append-only event log. Events post to Accounting through its posting service. Money is bigint minor units.

CREATE TABLE IF NOT EXISTS ln_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- The one rounding point of an interest amount; the default is declared here, once.
  rounding_mode varchar(12) NOT NULL DEFAULT 'HALF_UP'
    CHECK (rounding_mode IN ('HALF_UP','HALF_EVEN','HALF_DOWN','UP','DOWN')),
  -- Penalty (yearly, basis points) charged on an overdue instalment unless the account names its own.
  default_penalty_bp integer NOT NULL DEFAULT 0 CHECK (default_penalty_bp >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ln_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  kind varchar(24) NOT NULL
    CHECK (kind IN ('loan_taken','loan_given','mortgage','deposit_fixed','deposit_recurring')),
  method varchar(16) NOT NULL DEFAULT 'emi' CHECK (method IN ('emi','flat','interest_only')),
  day_count varchar(8) NOT NULL DEFAULT '30_360' CHECK (day_count IN ('30_360','act_365','act_360')),
  -- Ledgers it posts to (validated by Accounting when posted): the principal, the interest and the bank or cash side.
  principal_ledger_id uuid,
  interest_ledger_id uuid,
  accrued_ledger_id uuid,
  settlement_ledger_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ln_products_code ON ln_products (lower(code));

CREATE TABLE IF NOT EXISTS ln_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_no varchar(64) NOT NULL,
  product_id uuid NOT NULL REFERENCES ln_products (id),
  party_ref varchar(255) NOT NULL,
  branch_id uuid, -- no foreign key (ADR 0091): validated through BranchesService
  principal_minor bigint NOT NULL CHECK (principal_minor > 0),
  currency char(3) NOT NULL,
  rate_bp integer NOT NULL CHECK (rate_bp >= 0),
  penalty_bp integer CHECK (penalty_bp >= 0),
  term_months integer NOT NULL CHECK (term_months > 0),
  start_date date NOT NULL,
  collateral_ref varchar(255),
  status varchar(8) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','closed')),
  -- Principal still owed and interest accrued but not yet paid; changed only by events.
  outstanding_minor bigint NOT NULL DEFAULT 0 CHECK (outstanding_minor >= 0),
  accrued_minor bigint NOT NULL DEFAULT 0 CHECK (accrued_minor >= 0),
  accrued_through date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ln_accounts_no ON ln_accounts (lower(account_no));
CREATE INDEX IF NOT EXISTS idx_ln_accounts_status ON ln_accounts (status);

-- A floating-rate change, dated; never updated.
CREATE TABLE IF NOT EXISTS ln_rate_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES ln_accounts (id),
  effective_from date NOT NULL,
  rate_bp integer NOT NULL CHECK (rate_bp >= 0),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, effective_from)
);

CREATE TABLE IF NOT EXISTS ln_schedule_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES ln_accounts (id),
  seq integer NOT NULL CHECK (seq > 0),
  due_date date NOT NULL,
  principal_minor bigint NOT NULL CHECK (principal_minor >= 0),
  interest_minor bigint NOT NULL CHECK (interest_minor >= 0),
  balance_minor bigint NOT NULL CHECK (balance_minor >= 0),
  paid_principal_minor bigint NOT NULL DEFAULT 0 CHECK (paid_principal_minor >= 0),
  paid_interest_minor bigint NOT NULL DEFAULT 0 CHECK (paid_interest_minor >= 0),
  -- Set when a prepayment rebuilds the schedule: the old lines stay as history.
  superseded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ln_schedule_account ON ln_schedule_lines (account_id, seq);

-- Append-only: every money movement of an account, with the voucher it posted.
CREATE TABLE IF NOT EXISTS ln_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES ln_accounts (id),
  type varchar(12) NOT NULL
    CHECK (type IN ('disbursal','repayment','prepayment','accrual','penalty','closure')),
  event_date date NOT NULL,
  principal_minor bigint NOT NULL DEFAULT 0 CHECK (principal_minor >= 0),
  interest_minor bigint NOT NULL DEFAULT 0 CHECK (interest_minor >= 0),
  penalty_minor bigint NOT NULL DEFAULT 0 CHECK (penalty_minor >= 0),
  currency char(3) NOT NULL,
  voucher_id uuid,
  idempotency_key varchar(128) NOT NULL,
  note varchar(500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_ln_events_account ON ln_events (account_id, event_date);
