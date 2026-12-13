-- INV-6 / INV-7 / I-9 / I-11: reorder thresholds, HSN/SAC link, dated item tax codes, and dated UoM conversions.

ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS reorder_level bigint CHECK (reorder_level >= 0);
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS reorder_qty bigint CHECK (reorder_qty >= 0);
ALTER TABLE iv_items ADD COLUMN IF NOT EXISTS hsn_code_id uuid;

-- Dated item tax classification (INV-7, I-6, I-9). Append-only: a change adds a row, never edits.
CREATE TABLE IF NOT EXISTS iv_item_tax_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES iv_items (id),
  tax_code_id uuid,
  price_includes_tax boolean NOT NULL DEFAULT false,
  effective_from date NOT NULL,
  effective_to date,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_iv_item_tax_codes_item_date
  ON iv_item_tax_codes (item_id, effective_from DESC, id DESC);

-- Dated UoM conversions per item (I-4, I-9). Append-only: a change adds a row, never edits.
CREATE TABLE IF NOT EXISTS iv_uom_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES iv_items (id),
  from_uom_id uuid NOT NULL REFERENCES iv_uoms (id),
  to_uom_id uuid NOT NULL REFERENCES iv_uoms (id),
  numerator bigint NOT NULL CHECK (numerator > 0),
  denominator bigint NOT NULL CHECK (denominator > 0),
  effective_from date NOT NULL,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iv_uom_conversions_diff_uoms CHECK (from_uom_id <> to_uom_id)
);
CREATE INDEX IF NOT EXISTS idx_iv_uom_conversions_item_date
  ON iv_uom_conversions (item_id, effective_from DESC, id DESC);
