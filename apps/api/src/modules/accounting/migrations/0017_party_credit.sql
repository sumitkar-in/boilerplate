-- P-3: a party's credit limit and credit terms (days). The days column is not named credit_*, which the money
-- column check reserves for amounts. The limit is money: bigint minor units plus its currency,
-- which is the tenant's base currency when it is set. Credit days default a bill's due date. A limit only
-- ever produces a warning on a sales invoice, never a block.
CREATE TABLE IF NOT EXISTS ac_party_credit (
  party_id uuid PRIMARY KEY REFERENCES ac_parties (id) ON DELETE CASCADE,
  credit_limit_minor bigint CHECK (credit_limit_minor IS NULL OR credit_limit_minor >= 0),
  currency char(3),
  terms_days integer CHECK (terms_days IS NULL OR terms_days >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((credit_limit_minor IS NULL) = (currency IS NULL))
);
