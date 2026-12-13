-- Item prices and lot tracking (ADR 0103). Prices are minor units of the inventory currency (iv_settings.currency).
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS purchase_price_minor bigint CHECK (purchase_price_minor >= 0);
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS sale_price_minor bigint CHECK (sale_price_minor >= 0);
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS tracking varchar(8) NOT NULL DEFAULT 'none'
  CHECK (tracking IN ('none', 'batch', 'serial', 'imei'));
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS has_expiry boolean NOT NULL DEFAULT false;
ALTER TABLE iv_items DROP CONSTRAINT IF EXISTS iv_items_expiry_batch;
ALTER TABLE iv_items ADD CONSTRAINT iv_items_expiry_batch CHECK (NOT has_expiry OR tracking = 'batch');
ALTER TABLE iv_settings ADD COLUMN IF NOT EXISTS near_expiry_days integer NOT NULL DEFAULT 30 CHECK (near_expiry_days BETWEEN 1 AND 730);

-- Tenant-defined extra fields of a lot (colour, warranty, ...): a lot's attributes hold only these codes.
CREATE TABLE IF NOT EXISTS iv_lot_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  label varchar(100) NOT NULL,
  kind varchar(8) NOT NULL CHECK (kind IN ('text', 'number', 'date')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_lot_fields_code ON iv_lot_fields (lower(code));

-- A lot: one batch, or one serial or IMEI unit, of one item.
CREATE TABLE IF NOT EXISTS iv_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES iv_items (id),
  lot_no varchar(64) NOT NULL,
  expiry_date date,
  mfg_date date,
  unit_cost_minor bigint CHECK (unit_cost_minor >= 0),
  sale_price_minor bigint CHECK (sale_price_minor >= 0),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iv_lots_dates CHECK (mfg_date IS NULL OR expiry_date IS NULL OR mfg_date <= expiry_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_lots_item_no ON iv_lots (item_id, lower(lot_no));
CREATE INDEX IF NOT EXISTS idx_iv_lots_expiry ON iv_lots (expiry_date) WHERE expiry_date IS NOT NULL;

ALTER TABLE iv_stock_moves ADD COLUMN IF NOT EXISTS lot_id uuid REFERENCES iv_lots (id);
CREATE INDEX IF NOT EXISTS idx_iv_stock_moves_lot ON iv_stock_moves (lot_id) WHERE lot_id IS NOT NULL;

-- Stock of a lot per warehouse; maintained by the same trigger as the item level, so the two always move together.
CREATE TABLE IF NOT EXISTS iv_lot_levels (
  lot_id uuid NOT NULL REFERENCES iv_lots (id),
  warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  item_id uuid NOT NULL REFERENCES iv_items (id),
  qty_on_hand bigint NOT NULL DEFAULT 0,
  value_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  PRIMARY KEY (lot_id, warehouse_id)
);
CREATE INDEX IF NOT EXISTS idx_iv_lot_levels_item ON iv_lot_levels (item_id, warehouse_id);

CREATE OR REPLACE FUNCTION iv_apply_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE on_hand bigint;
DECLARE lot_on_hand bigint;
BEGIN
  INSERT INTO iv_stock_levels (item_id, warehouse_id, qty_on_hand, value_minor, currency)
  VALUES (NEW.item_id, NEW.warehouse_id, NEW.qty_delta, NEW.value_delta_minor, NEW.currency)
  ON CONFLICT (item_id, warehouse_id) DO UPDATE
    SET qty_on_hand = iv_stock_levels.qty_on_hand + excluded.qty_on_hand,
        value_minor = iv_stock_levels.value_minor + excluded.value_minor
  RETURNING qty_on_hand INTO on_hand;
  IF on_hand < 0 AND NOT (SELECT allow_negative FROM iv_settings) THEN
    RAISE EXCEPTION 'stock cannot go below zero' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.lot_id IS NOT NULL THEN
    INSERT INTO iv_lot_levels (lot_id, warehouse_id, item_id, qty_on_hand, value_minor, currency)
    VALUES (NEW.lot_id, NEW.warehouse_id, NEW.item_id, NEW.qty_delta, NEW.value_delta_minor, NEW.currency)
    ON CONFLICT (lot_id, warehouse_id) DO UPDATE
      SET qty_on_hand = iv_lot_levels.qty_on_hand + excluded.qty_on_hand,
          value_minor = iv_lot_levels.value_minor + excluded.value_minor
    RETURNING qty_on_hand INTO lot_on_hand;
    -- A lot can never go below zero, whatever the tenant allows for plain items.
    IF lot_on_hand < 0 THEN
      RAISE EXCEPTION 'lot stock cannot go below zero' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
