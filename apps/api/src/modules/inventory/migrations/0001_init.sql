-- Inventory masters (docs/modules/inventory-module.md, INV-2). Applied to tenants with the feature enabled.

-- One row. Defaults for the codes generated when a user gives none are declared here, once.
CREATE TABLE IF NOT EXISTS iv_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  category_prefix varchar(16) NOT NULL DEFAULT 'IG',
  item_prefix varchar(16) NOT NULL DEFAULT 'IT',
  code_padding integer NOT NULL DEFAULT 5 CHECK (code_padding BETWEEN 0 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO iv_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS iv_uoms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(16) NOT NULL,
  name varchar(100) NOT NULL,
  -- The unit quantity code used on tax documents.
  uqc varchar(8),
  qty_scale integer NOT NULL CHECK (qty_scale BETWEEN 0 AND 4),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_uoms_code ON iv_uoms (lower(code));

CREATE TABLE IF NOT EXISTS iv_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  description text,
  parent_id uuid REFERENCES iv_categories (id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iv_categories_not_own_parent CHECK (parent_id <> id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_categories_code ON iv_categories (lower(code));
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_categories_name ON iv_categories (lower(name));
CREATE INDEX IF NOT EXISTS idx_iv_categories_parent ON iv_categories (parent_id);

CREATE TABLE IF NOT EXISTS iv_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku varchar(64) NOT NULL,
  name varchar(255) NOT NULL,
  alias varchar(255),
  barcode varchar(64),
  kind varchar(16) NOT NULL CHECK (kind IN ('goods', 'service')),
  category_id uuid REFERENCES iv_categories (id),
  base_uom_id uuid NOT NULL REFERENCES iv_uoms (id),
  is_stocked boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iv_items_only_goods_stocked CHECK (NOT is_stocked OR kind = 'goods')
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_items_sku ON iv_items (lower(sku));
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_items_name ON iv_items (coalesce(category_id, '00000000-0000-0000-0000-000000000000'), lower(name));
CREATE INDEX IF NOT EXISTS idx_iv_items_category ON iv_items (category_id);
CREATE INDEX IF NOT EXISTS idx_iv_items_uom ON iv_items (base_uom_id);
