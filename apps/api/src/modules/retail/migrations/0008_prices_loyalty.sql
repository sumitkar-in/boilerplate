CREATE TABLE IF NOT EXISTS retail_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL,
  party_id uuid,
  group_id uuid,
  price_minor bigint NOT NULL CHECK (price_minor >= 0),
  currency char(3) NOT NULL,
  valid_from date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((party_id IS NULL) <> (group_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS retail_prices_one ON retail_prices
  (item_id, coalesce(party_id, group_id), valid_from);
-- Points are only ever added to: a balance is the sum of what happened.
CREATE TABLE IF NOT EXISTS retail_loyalty_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL,
  bill_id uuid NOT NULL REFERENCES retail_bills(id),
  ref_id uuid NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('earn', 'redeem', 'reverse', 'restore')),
  points integer NOT NULL,
  entry_date date NOT NULL,
  expires_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS retail_loyalty_once ON retail_loyalty_ledger (ref_id, kind);
CREATE INDEX IF NOT EXISTS retail_loyalty_party ON retail_loyalty_ledger (party_id, created_at);
ALTER TABLE retail_settings ADD COLUMN loyalty_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE retail_settings ADD COLUMN loyalty_earn_per_minor bigint NOT NULL DEFAULT 10000 CHECK (loyalty_earn_per_minor > 0);
ALTER TABLE retail_settings ADD COLUMN loyalty_point_value_minor bigint NOT NULL DEFAULT 100 CHECK (loyalty_point_value_minor > 0);
ALTER TABLE retail_settings ADD COLUMN loyalty_min_redeem integer NOT NULL DEFAULT 1 CHECK (loyalty_min_redeem > 0);
ALTER TABLE retail_settings ADD COLUMN loyalty_expiry_days integer CHECK (loyalty_expiry_days > 0);
