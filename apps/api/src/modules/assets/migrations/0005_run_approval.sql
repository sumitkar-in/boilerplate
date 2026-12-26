ALTER TABLE assets_settings ADD COLUMN IF NOT EXISTS depreciation_approval boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS assets_run_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_end date NOT NULL,
  fingerprint char(64) NOT NULL,
  approval_request_id uuid NOT NULL,
  run_id uuid REFERENCES assets_runs(id),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
