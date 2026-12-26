-- A reversed run stays in history; its period can be run again (ADR 0140).
CREATE TABLE IF NOT EXISTS assets_run_reversals (
  run_id uuid PRIMARY KEY REFERENCES assets_runs (id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE assets_runs DROP CONSTRAINT IF EXISTS assets_runs_period_end_key;
ALTER TABLE assets_depreciation DROP CONSTRAINT IF EXISTS assets_depreciation_asset_id_to_date_key;
