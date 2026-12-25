-- Income-tax deducted (TDS) or collected (TCS) at source. Rates and thresholds are dated rows.
CREATE TABLE IF NOT EXISTS ac_withholding_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(128) NOT NULL,
  kind varchar(3) NOT NULL CHECK (kind IN ('tds', 'tcs')),
  law_ref varchar(64),
  rate_bp integer NOT NULL CHECK (rate_bp >= 0 AND rate_bp <= 10000),
  single_threshold_minor bigint,
  annual_threshold_minor bigint,
  excess_only boolean NOT NULL DEFAULT false,
  currency char(3) NOT NULL,
  ledger_id uuid NOT NULL REFERENCES ac_ledgers(id),
  effective_from date NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (code, effective_from)
);
CREATE TABLE IF NOT EXISTS ac_withholding_entries (
  voucher_id uuid PRIMARY KEY REFERENCES ac_vouchers(id),
  party_id uuid NOT NULL REFERENCES ac_parties(id),
  section_code varchar(32) NOT NULL,
  kind varchar(3) NOT NULL,
  entry_date date NOT NULL,
  year_start date NOT NULL,
  base_minor bigint NOT NULL,
  rate_bp integer NOT NULL,
  amount_minor bigint NOT NULL,
  currency char(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS ac_withholding_entries_total_idx
  ON ac_withholding_entries (party_id, section_code, year_start);
