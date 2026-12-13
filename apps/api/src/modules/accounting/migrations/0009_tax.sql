-- T-178 PR 1: tax codes, dated insert-only rates, party tax profiles, tax settings.
-- Archetype-neutral (TAX.md): a code carries components; each component has a scope (always, within one
-- sub-jurisdiction, or between two) and a rate in basis points. Display names come from the rule pack.
-- Presets are planning defaults until an adviser signs them off (verified = false).

CREATE TABLE IF NOT EXISTS ac_tax_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('goods', 'service')),
  rate_class varchar(16) NOT NULL
    CHECK (rate_class IN ('standard', 'reduced', 'zero', 'exempt', 'out-of-scope', 'special')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ac_tax_codes_code_format CHECK (code ~ '^[A-Za-z0-9][A-Za-z0-9_-]*$')
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_tax_codes_code_uq ON ac_tax_codes (lower(code));

-- A rate applies from effective_from until the next row for the same code and component begins. Rows are
-- insert-only (no effective_to to update), so a rate change is a new row and tax already posted keeps
-- the rate row id and rate_bp it used.
CREATE TABLE IF NOT EXISTS ac_tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_code_id uuid NOT NULL REFERENCES ac_tax_codes(id) ON DELETE RESTRICT,
  component varchar(24) NOT NULL CHECK (component ~ '^[a-z][a-z0-9-]*$'),
  label varchar(64) NOT NULL,
  scope varchar(8) NOT NULL CHECK (scope IN ('always', 'within', 'between')),
  rate_bp integer NOT NULL CHECK (rate_bp >= 0 AND rate_bp <= 100000),
  effective_from date NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  source varchar(255),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tax_code_id, component, effective_from)
);
CREATE INDEX IF NOT EXISTS ac_tax_rates_lookup_idx ON ac_tax_rates (tax_code_id, component, effective_from);

CREATE OR REPLACE FUNCTION ac_block_tax_rate_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Tax rates are immutable: % on % is not allowed, add a new rate with a later effective date', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_tax_rates_immutable ON ac_tax_rates;
CREATE TRIGGER ac_tax_rates_immutable BEFORE UPDATE OR DELETE ON ac_tax_rates
  FOR EACH ROW EXECUTE FUNCTION ac_block_tax_rate_mutation();
-- Row triggers do not fire on TRUNCATE.
DROP TRIGGER IF EXISTS ac_tax_rates_no_truncate ON ac_tax_rates;
CREATE TRIGGER ac_tax_rates_no_truncate BEFORE TRUNCATE ON ac_tax_rates
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_tax_rate_mutation();

-- Where a party is, for deciding within or between sub-jurisdictions. Kept apart from ac_parties (TAX.md).
CREATE TABLE IF NOT EXISTS ac_party_tax_profiles (
  party_id uuid PRIMARY KEY REFERENCES ac_parties(id) ON DELETE CASCADE,
  jurisdiction_code varchar(32) NOT NULL,
  is_consumer boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One row per tenant (the boolean primary key can only be true).
CREATE TABLE IF NOT EXISTS ac_tax_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  jurisdiction_code varchar(32),
  scheme varchar(16) NOT NULL DEFAULT 'regular' CHECK (scheme IN ('regular', 'simplified', 'group')),
  price_inclusive_default boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
