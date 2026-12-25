ALTER TABLE iv_settings ADD COLUMN low_stock_alerts boolean NOT NULL DEFAULT false;
ALTER TABLE iv_settings ADD COLUMN low_stock_recipients text NOT NULL DEFAULT '';
-- One row per item already reported, so it is mailed once until its stock recovers.
CREATE TABLE IF NOT EXISTS iv_low_stock_alerts (
  item_id uuid PRIMARY KEY REFERENCES iv_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
