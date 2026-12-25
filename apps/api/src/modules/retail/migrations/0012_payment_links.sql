CREATE TABLE IF NOT EXISTS retail_gateway_accounts (
  provider varchar(16) PRIMARY KEY CHECK (provider IN ('razorpay', 'payu', 'fake')),
  is_live boolean NOT NULL DEFAULT false,
  key_id varchar(128) NOT NULL,
  secret_sealed text NOT NULL,
  merchant_id varchar(64),
  mode_id uuid NOT NULL REFERENCES retail_payment_modes (id),
  is_active boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_gateway_active ON retail_gateway_accounts ((true)) WHERE is_active;
CREATE TABLE IF NOT EXISTS retail_payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference varchar(25) NOT NULL UNIQUE,
  provider varchar(16) NOT NULL,
  provider_id varchar(128),
  url text,
  bill_id uuid NOT NULL REFERENCES retail_bills (id),
  party_id uuid NOT NULL,
  branch_id uuid,
  currency char(3) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  status varchar(16) NOT NULL CHECK (status IN
    ('creating', 'unknown', 'pending', 'paid', 'posted', 'mismatch', 'expired', 'cancelled', 'failed')),
  paid_minor bigint,
  paid_on date,
  payment_id varchar(128),
  advance_id uuid,
  failure varchar(255),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One link per bill that could still take money.
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_payment_links_open ON retail_payment_links (bill_id)
  WHERE status IN ('creating', 'unknown', 'pending', 'paid');
