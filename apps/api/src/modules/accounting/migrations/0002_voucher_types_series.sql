-- T-171: voucher types and numbering series. Numbers themselves live in the tenant `number_series`
-- table (gapless, locked per series and period); a series here only describes how to format and reset them.
CREATE TABLE IF NOT EXISTS ac_voucher_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(16) NOT NULL,
  name varchar(255) NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('journal', 'payment', 'receipt', 'contra', 'sales', 'purchase', 'credit_note', 'debit_note')),
  is_system boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_voucher_types_code_uq ON ac_voucher_types (lower(code));

CREATE TABLE IF NOT EXISTS ac_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_type_id uuid NOT NULL REFERENCES ac_voucher_types(id) ON DELETE RESTRICT,
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  prefix_template varchar(32) NOT NULL DEFAULT '',
  padding smallint NOT NULL DEFAULT 5 CHECK (padding BETWEEN 0 AND 12),
  reset_policy varchar(16) NOT NULL DEFAULT 'fiscal-year' CHECK (reset_policy IN ('never', 'calendar-year', 'fiscal-year', 'monthly')),
  fiscal_year_start_month smallint NOT NULL DEFAULT 4 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_series_code_uq ON ac_series (lower(code));
-- At most one default series per voucher type.
CREATE UNIQUE INDEX IF NOT EXISTS ac_series_default_uq ON ac_series (voucher_type_id) WHERE is_default;
CREATE INDEX IF NOT EXISTS ac_series_type_idx ON ac_series (voucher_type_id);
