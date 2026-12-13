-- Fixed assets (finance core): categories with a depreciation profile, the asset register, depreciation runs and
-- disposals. Depreciation and disposals post to Accounting through its posting service. Money is bigint minor units.

CREATE TABLE IF NOT EXISTS assets_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- Where the gain or loss on a disposal goes.
  gain_loss_ledger_id uuid,
  -- The one rounding point of a depreciation amount; the default is declared here, once.
  rounding_mode varchar(12) NOT NULL DEFAULT 'HALF_UP'
    CHECK (rounding_mode IN ('HALF_UP','HALF_EVEN','HALF_DOWN','UP','DOWN')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assets_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  method varchar(3) NOT NULL CHECK (method IN ('slm', 'wdv')),
  useful_life_months integer CHECK (useful_life_months > 0),
  salvage_bp integer NOT NULL DEFAULT 0 CHECK (salvage_bp BETWEEN 0 AND 10000),
  rate_bp integer CHECK (rate_bp BETWEEN 1 AND 10000),
  -- The ledgers depreciation and disposals post to (validated by Accounting when they are posted).
  asset_ledger_id uuid,
  accumulated_ledger_id uuid,
  expense_ledger_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assets_categories_method_data CHECK (
    (method = 'slm' AND useful_life_months IS NOT NULL) OR (method = 'wdv' AND rate_bp IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_categories_code ON assets_categories (lower(code));

CREATE TABLE IF NOT EXISTS assets_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_no varchar(64) NOT NULL,
  name varchar(255) NOT NULL,
  category_id uuid NOT NULL REFERENCES assets_categories (id),
  branch_id uuid, -- no foreign key (ADR 0091): validated through BranchesService
  purchase_date date NOT NULL,
  -- The day depreciation starts, counted in; set when the asset is capitalised.
  start_date date,
  cost_minor bigint NOT NULL CHECK (cost_minor > 0),
  salvage_minor bigint NOT NULL DEFAULT 0 CHECK (salvage_minor >= 0),
  currency char(3) NOT NULL,
  -- The profile is copied from the category when the asset is created, so a later category change leaves it alone.
  method varchar(3) NOT NULL CHECK (method IN ('slm', 'wdv')),
  life_months integer CHECK (life_months > 0),
  rate_bp integer CHECK (rate_bp BETWEEN 1 AND 10000),
  depreciated_minor bigint NOT NULL DEFAULT 0 CHECK (depreciated_minor >= 0),
  depreciated_through date,
  status varchar(10) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'disposed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assets_assets_salvage CHECK (salvage_minor <= cost_minor),
  CONSTRAINT assets_assets_depreciated CHECK (depreciated_minor <= cost_minor - salvage_minor),
  CONSTRAINT assets_assets_active_start CHECK (status = 'draft' OR start_date IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_assets_no ON assets_assets (lower(asset_no));
CREATE INDEX IF NOT EXISTS idx_assets_assets_category ON assets_assets (category_id);

-- One run per period end; the amounts are in assets_depreciation.
CREATE TABLE IF NOT EXISTS assets_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_end date NOT NULL UNIQUE,
  total_minor bigint NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assets_depreciation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES assets_runs (id),
  asset_id uuid NOT NULL REFERENCES assets_assets (id),
  from_date date NOT NULL,
  to_date date NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  book_value_after_minor bigint NOT NULL,
  voucher_id uuid NOT NULL,
  UNIQUE (asset_id, to_date)
);

CREATE TABLE IF NOT EXISTS assets_disposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL UNIQUE REFERENCES assets_assets (id),
  method varchar(10) NOT NULL CHECK (method IN ('sale', 'scrap', 'donation', 'write_off')),
  disposed_on date NOT NULL,
  proceeds_minor bigint NOT NULL DEFAULT 0 CHECK (proceeds_minor >= 0),
  -- Depreciation from the last run to the disposal day, posted in the disposal's own journal.
  catchup_minor bigint NOT NULL DEFAULT 0 CHECK (catchup_minor >= 0),
  book_value_minor bigint NOT NULL,
  gain_loss_minor bigint NOT NULL,
  voucher_id uuid NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Posted runs and depreciation lines are history: they are never edited or removed; a mistake is a new entry.
CREATE OR REPLACE FUNCTION assets_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only (% refused)', TG_TABLE_NAME, TG_OP;
END $$;
DROP TRIGGER IF EXISTS assets_runs_immutable ON assets_runs;
CREATE TRIGGER assets_runs_immutable BEFORE UPDATE OR DELETE ON assets_runs
  FOR EACH ROW EXECUTE FUNCTION assets_append_only();
DROP TRIGGER IF EXISTS assets_depreciation_immutable ON assets_depreciation;
CREATE TRIGGER assets_depreciation_immutable BEFORE UPDATE OR DELETE ON assets_depreciation
  FOR EACH ROW EXECUTE FUNCTION assets_append_only();
DROP TRIGGER IF EXISTS assets_disposals_immutable ON assets_disposals;
CREATE TRIGGER assets_disposals_immutable BEFORE UPDATE OR DELETE ON assets_disposals
  FOR EACH ROW EXECUTE FUNCTION assets_append_only();
