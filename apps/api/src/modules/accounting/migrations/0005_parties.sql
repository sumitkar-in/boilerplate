-- T-177 PR 1: parties (customers and vendors). One table with a kind. Each party owns its own sub-ledger(s) under
-- Trade Receivables / Trade Payables, created in the same transaction as the party, so the ledger report is the
-- party statement and later bill and settlement rules can tell which party a voucher line belongs to without
-- touching the append-only voucher lines. Bills and allocations arrive in 0006.
CREATE TABLE IF NOT EXISTS ac_parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL,
  name varchar(255) NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('customer', 'vendor', 'both')),
  receivable_ledger_id uuid UNIQUE REFERENCES ac_ledgers (id) ON DELETE RESTRICT,
  payable_ledger_id uuid UNIQUE REFERENCES ac_ledgers (id) ON DELETE RESTRICT,
  email varchar(320),
  phone varchar(32),
  tax_id varchar(64),
  -- Plain uuid, no foreign key: crm_* tables exist only in tenants with CRM enabled. T-181 fills it.
  crm_account_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- the kind decides which ledgers must exist
  CONSTRAINT ac_parties_ledgers_match_kind CHECK (
    (receivable_ledger_id IS NOT NULL) = (kind IN ('customer', 'both'))
    AND (payable_ledger_id IS NOT NULL) = (kind IN ('vendor', 'both'))
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_parties_code_uq ON ac_parties (lower(code));
CREATE UNIQUE INDEX IF NOT EXISTS ac_parties_crm_account_uq ON ac_parties (crm_account_id) WHERE crm_account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ac_parties_name_idx ON ac_parties (lower(name));
