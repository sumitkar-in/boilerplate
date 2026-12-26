ALTER TABLE assets_assets ADD COLUMN IF NOT EXISTS rebased_from date;
ALTER TABLE assets_assets ADD COLUMN IF NOT EXISTS rebased_minor bigint NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS assets_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES assets_assets(id),
  kind varchar(16) NOT NULL CHECK (kind IN ('transfer','maintenance','impairment')),
  event_date date NOT NULL,
  note varchar(250),
  amount_minor bigint CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  voucher_id uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assets_events_asset_idx ON assets_events (asset_id, event_date);
