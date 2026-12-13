-- Bank accounts (ADR 0096). Each has its own ledger. The full account number is never stored.
CREATE TABLE IF NOT EXISTS ac_bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL,
  name varchar(255) NOT NULL,
  account_type varchar(16) NOT NULL CHECK (account_type IN ('current', 'savings', 'overdraft', 'cash_credit')),
  bank_name varchar(255) NOT NULL,
  ifsc varchar(11),
  account_last4 char(4) NOT NULL CHECK (account_last4 ~ '^[0-9]{4}$'),
  overdraft_limit_minor bigint NOT NULL DEFAULT 0
    CHECK (overdraft_limit_minor >= 0 AND overdraft_limit_minor <= 9000000000000000000),
  currency char(3) NOT NULL,
  ledger_id uuid NOT NULL UNIQUE REFERENCES ac_ledgers(id) ON DELETE RESTRICT,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_bank_accounts_code_uq ON ac_bank_accounts (lower(code));

-- Branches allowed to post to an account. No row for an account means every branch. No FK: branches are core.
CREATE TABLE IF NOT EXISTS ac_bank_account_branches (
  bank_account_id uuid NOT NULL REFERENCES ac_bank_accounts(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL,
  PRIMARY KEY (bank_account_id, branch_id)
);

-- Where a new bank account's ledger goes (one row).
CREATE TABLE IF NOT EXISTS ac_bank_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  group_id uuid NOT NULL REFERENCES ac_groups(id) ON DELETE RESTRICT,
  code_template varchar(32) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Existing tenants: the values of the default chart preset (rules/presets/chart-default.ts, bankAccount).
INSERT INTO ac_bank_settings (group_id, code_template)
SELECT id, 'B-{code}' FROM ac_groups WHERE template_code = 'bank'
ON CONFLICT DO NOTHING;
