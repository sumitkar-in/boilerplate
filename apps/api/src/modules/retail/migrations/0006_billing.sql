-- Billing and invoicing: bill discount, coupons, numbering series, drafts, advances and the invoice snapshot.

ALTER TABLE retail_bills
  ADD COLUMN IF NOT EXISTS bill_discount_minor bigint NOT NULL DEFAULT 0 CHECK (bill_discount_minor >= 0),
  ADD COLUMN IF NOT EXISTS coupon_code varchar(32),
  ADD COLUMN IF NOT EXISTS series_id uuid,
  ADD COLUMN IF NOT EXISTS replaces_bill_id uuid,
  -- Seller, buyer and place of supply as they stood when the bill posted: a later edit of a master changes no invoice.
  ADD COLUMN IF NOT EXISTS invoice_snapshot jsonb;

ALTER TABLE retail_bill_lines
  ADD COLUMN IF NOT EXISTS bill_discount_minor bigint NOT NULL DEFAULT 0 CHECK (bill_discount_minor >= 0),
  ADD COLUMN IF NOT EXISTS hsn_code varchar(8),
  ADD COLUMN IF NOT EXISTS unit_code varchar(16);

ALTER TABLE retail_settings
  ADD COLUMN IF NOT EXISTS advance_prefix varchar(12) NOT NULL DEFAULT 'ADV-',
  ADD COLUMN IF NOT EXISTS invoice_title varchar(60),
  ADD COLUMN IF NOT EXISTS invoice_terms varchar(2000),
  ADD COLUMN IF NOT EXISTS invoice_footer varchar(300),
  ADD COLUMN IF NOT EXISTS invoice_paper varchar(2) NOT NULL DEFAULT 'A4' CHECK (invoice_paper IN ('A4', 'A5')),
  ADD COLUMN IF NOT EXISTS invoice_show_hsn boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS invoice_show_discount boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS retail_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(100) NOT NULL,
  prefix varchar(12) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_series_code ON retail_series (lower(code));
-- Bill numbers are unique across series, so two series never share a prefix.
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_series_prefix ON retail_series (lower(prefix));

CREATE TABLE IF NOT EXISTS retail_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('percent', 'amount')),
  value_bp integer NOT NULL DEFAULT 0 CHECK (value_bp BETWEEN 0 AND 10000),
  value_minor bigint NOT NULL DEFAULT 0 CHECK (value_minor >= 0),
  min_bill_minor bigint NOT NULL DEFAULT 0 CHECK (min_bill_minor >= 0),
  valid_from date,
  valid_to date,
  max_uses integer CHECK (max_uses > 0),
  used_count integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_coupons_code ON retail_coupons (lower(code));

CREATE TABLE IF NOT EXISTS retail_bill_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label varchar(100) NOT NULL,
  branch_id uuid,
  party_id uuid,
  replaces_bill_id uuid,
  payload jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS retail_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number varchar(64) NOT NULL UNIQUE,
  advance_date date NOT NULL,
  party_id uuid NOT NULL,
  branch_id uuid,
  mode_id uuid NOT NULL REFERENCES retail_payment_modes (id),
  currency char(3) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  voucher_id uuid NOT NULL,
  note varchar(500),
  idempotency_key varchar(100) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- A reissued bill is priced the way the one it replaces was.
ALTER TABLE retail_bills ADD COLUMN price_inclusive boolean NOT NULL DEFAULT false;
