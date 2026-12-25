-- What an employee says they will claim against income tax for a tax year, and what was accepted of it.
CREATE TABLE IF NOT EXISTS pr_declarations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  fiscal_year integer NOT NULL,
  currency char(3) NOT NULL,
  regime varchar(3) CHECK (regime IN ('new','old')),
  status varchar(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','verified')),
  previous_income_minor bigint NOT NULL DEFAULT 0 CHECK (previous_income_minor >= 0),
  previous_tds_minor bigint NOT NULL DEFAULT 0 CHECK (previous_tds_minor >= 0),
  verified_by uuid,
  verified_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, fiscal_year)
);
CREATE TABLE IF NOT EXISTS pr_declaration_items (
  declaration_id uuid NOT NULL REFERENCES pr_declarations (id) ON DELETE CASCADE,
  code varchar(32) NOT NULL,
  declared_minor bigint NOT NULL CHECK (declared_minor >= 0),
  approved_minor bigint CHECK (approved_minor >= 0),
  currency char(3) NOT NULL,
  PRIMARY KEY (declaration_id, code)
);
CREATE TABLE IF NOT EXISTS pr_rent_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  declaration_id uuid NOT NULL REFERENCES pr_declarations (id) ON DELETE CASCADE,
  from_month varchar(7) NOT NULL,
  to_month varchar(7) NOT NULL,
  monthly_rent_minor bigint NOT NULL CHECK (monthly_rent_minor > 0),
  currency char(3) NOT NULL,
  city varchar(64) NOT NULL,
  -- Sealed like other identifiers.
  landlord_pan text,
  CHECK (to_month >= from_month)
);
-- From this calendar month of the tax year only approved amounts count. Empty: declared amounts count all year.
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS proof_cutoff_month integer
  CHECK (proof_cutoff_month BETWEEN 1 AND 12);
