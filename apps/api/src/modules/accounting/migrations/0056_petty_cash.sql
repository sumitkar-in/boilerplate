-- Petty cash boxes (PC-1): a cash ledger with a float limit, and the counts made of it.
CREATE TABLE IF NOT EXISTS ac_petty_cash (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  ledger_id uuid NOT NULL UNIQUE REFERENCES ac_ledgers(id),
  custodian_user_id uuid NOT NULL,
  float_minor bigint NOT NULL CHECK (float_minor > 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ac_petty_cash_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  petty_cash_id uuid NOT NULL REFERENCES ac_petty_cash(id),
  count_date date NOT NULL,
  book_minor bigint NOT NULL,
  counted_minor bigint NOT NULL CHECK (counted_minor >= 0),
  note text,
  draft_id uuid REFERENCES ac_voucher_drafts(id),
  counted_by uuid NOT NULL,
  client_key varchar(128) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS cash_difference_ledger_id uuid REFERENCES ac_ledgers(id);
