-- Retiring a rate (G-2): a retired row says a component has no rate from its date. Rates stay insert-only; a
-- later dated row for the same component brings it back.
ALTER TABLE ac_tax_rates ADD COLUMN IF NOT EXISTS retired boolean NOT NULL DEFAULT false;

-- HSN and SAC masters (G-3, G-4): the classification codes items and tax codes refer to. Kept on the books'
-- side beside tax; inventory items point at them by id.
CREATE TABLE IF NOT EXISTS ac_hsn_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(3) NOT NULL CHECK (kind IN ('hsn', 'sac')),
  code varchar(8) NOT NULL CHECK (code ~ '^[0-9]{2,8}$'),
  description varchar(500) NOT NULL,
  tax_code_id uuid REFERENCES ac_tax_codes (id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ac_hsn_codes_kind_code ON ac_hsn_codes (kind, code);

-- UQC master (G-5): the unit quantity codes used on tax invoices.
CREATE TABLE IF NOT EXISTS ac_uqc (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(8) NOT NULL CHECK (code ~ '^[A-Z]{2,8}$'),
  name varchar(100) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ac_uqc_code ON ac_uqc (code);
