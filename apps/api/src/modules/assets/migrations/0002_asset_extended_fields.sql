-- Asset module extended fields (3NF, idempotent, ADR 0091: no cross-module FKs).
-- Adds:
--   1. Auto-numbering settings on assets_settings (auto_generate_id, id_prefix, id_padding)
--   2. assets_sub_categories (normalized child of assets_categories with composite FK support)
--   3. assets_zones (hierarchical Building / Floor / Room / Area under a branch)
--   4. Extended Basic, Finance, and Depreciation columns on assets_assets (reusing cost_minor, start_date,
--      depreciated_minor, life_months so existing depreciation/disposal logic stays the single source of truth)
--   5. assets_attachments (primary image <= 2 MB + PDF documents <= 5 MB each)
--   6. assets_custody_history (append-only custody transfer audit trail)
--   7. Comprehensive FK, unique partial, and filter/sort indexes

-- 1. Settings: auto-generated Asset ID config
ALTER TABLE assets_settings
  ADD COLUMN IF NOT EXISTS auto_generate_id boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS id_prefix varchar(16) NOT NULL DEFAULT 'ASCH',
  ADD COLUMN IF NOT EXISTS id_padding integer NOT NULL DEFAULT 6;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'assets_settings_id_padding_chk'
      AND connamespace = current_schema()::regnamespace
  ) THEN
    ALTER TABLE assets_settings
      ADD CONSTRAINT assets_settings_id_padding_chk CHECK (id_padding BETWEEN 1 AND 12);
  END IF;
END $$;

-- 2. Sub-categories (3NF under assets_categories)
CREATE TABLE IF NOT EXISTS assets_sub_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES assets_categories (id),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_sub_categories_cat_code
  ON assets_sub_categories (category_id, lower(code))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_sub_categories_id_cat
  ON assets_sub_categories (id, category_id);

CREATE INDEX IF NOT EXISTS idx_assets_sub_categories_cat_active
  ON assets_sub_categories (category_id, is_active)
  WHERE deleted_at IS NULL;

-- 3. Physical zones hierarchy (Building / Floor / Room / Area)
CREATE TABLE IF NOT EXISTS assets_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL, -- core/org branch (ADR 0091: no cross-module FK)
  parent_id uuid REFERENCES assets_zones (id),
  zone_type varchar(16) NOT NULL
    CHECK (zone_type IN ('building', 'floor', 'room', 'area')),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT assets_zones_not_self CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_zones_branch_parent_code
  ON assets_zones (
    branch_id,
    COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(code)
  )
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_zones_branch_type
  ON assets_zones (branch_id, zone_type)
  WHERE is_active = true AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_zones_parent
  ON assets_zones (parent_id)
  WHERE parent_id IS NOT NULL;

-- 4. Extended columns on assets_assets
ALTER TABLE assets_assets
  ADD COLUMN IF NOT EXISTS asset_type varchar(32) NOT NULL DEFAULT 'tangible_fixed',
  ADD COLUMN IF NOT EXISTS sub_category_id uuid,
  ADD COLUMN IF NOT EXISTS zone_id uuid REFERENCES assets_zones (id),
  ADD COLUMN IF NOT EXISTS uom_code varchar(16) NOT NULL DEFAULT 'nos',
  ADD COLUMN IF NOT EXISTS condition varchar(16) NOT NULL DEFAULT 'excellent',
  ADD COLUMN IF NOT EXISTS ownership_type varchar(16) NOT NULL DEFAULT 'owned',
  ADD COLUMN IF NOT EXISTS brand varchar(100),
  ADD COLUMN IF NOT EXISTS model varchar(100),
  ADD COLUMN IF NOT EXISTS serial_number varchar(128),
  ADD COLUMN IF NOT EXISTS warranty_expiry_date date,
  ADD COLUMN IF NOT EXISTS custodian_employee_id uuid, -- employees module (ADR 0091: no FK)
  ADD COLUMN IF NOT EXISTS latitude numeric(9, 6),
  ADD COLUMN IF NOT EXISTS longitude numeric(9, 6),
  ADD COLUMN IF NOT EXISTS description varchar(250),
  ADD COLUMN IF NOT EXISTS purchase_price_minor bigint,
  ADD COLUMN IF NOT EXISTS vendor_party_id uuid, -- accounting parties module (ADR 0091: no FK)
  ADD COLUMN IF NOT EXISTS purchase_order_no varchar(64),
  ADD COLUMN IF NOT EXISTS invoice_no varchar(64),
  ADD COLUMN IF NOT EXISTS invoice_date date,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Backfill purchase_price_minor from existing cost_minor before adding NOT NULL
UPDATE assets_assets SET purchase_price_minor = cost_minor WHERE purchase_price_minor IS NULL;
ALTER TABLE assets_assets ALTER COLUMN purchase_price_minor SET NOT NULL;

-- Constraints on assets_assets (idempotent via pg_constraint checks)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_asset_type_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_asset_type_chk
      CHECK (asset_type IN ('tangible_fixed', 'intangible', 'low_value', 'leased', 'cwip'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_condition_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_condition_chk
      CHECK (condition IN ('excellent', 'good', 'fair', 'poor', 'damaged', 'scrap'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_ownership_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_ownership_chk
      CHECK (ownership_type IN ('owned', 'leased', 'rented', 'client_owned'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_lat_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_lat_chk
      CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_lng_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_lng_chk
      CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_geo_pair_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_geo_pair_chk
      CHECK ((latitude IS NULL) = (longitude IS NULL));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'assets_assets_purchase_price_chk' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT assets_assets_purchase_price_chk
      CHECK (purchase_price_minor >= 0);
  END IF;

  -- Composite FK guarantees sub_category_id always belongs to category_id
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assets_assets_sub_category_pair' AND connamespace = current_schema()::regnamespace) THEN
    ALTER TABLE assets_assets
      ADD CONSTRAINT fk_assets_assets_sub_category_pair
      FOREIGN KEY (sub_category_id, category_id)
      REFERENCES assets_sub_categories (id, category_id);
  END IF;
END $$;

-- Indexes on assets_assets
CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_assets_serial_no
  ON assets_assets (lower(serial_number))
  WHERE serial_number IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_branch_status
  ON assets_assets (branch_id, status, asset_no);

CREATE INDEX IF NOT EXISTS idx_assets_assets_sub_category
  ON assets_assets (sub_category_id)
  WHERE sub_category_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_zone
  ON assets_assets (zone_id)
  WHERE zone_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_custodian
  ON assets_assets (custodian_employee_id)
  WHERE custodian_employee_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_vendor
  ON assets_assets (vendor_party_id)
  WHERE vendor_party_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_warranty_expiry
  ON assets_assets (warranty_expiry_date)
  WHERE warranty_expiry_date IS NOT NULL AND status <> 'disposed';

CREATE INDEX IF NOT EXISTS idx_assets_assets_condition_type
  ON assets_assets (asset_type, condition)
  WHERE status <> 'disposed';

CREATE INDEX IF NOT EXISTS idx_assets_assets_depreciation_due
  ON assets_assets (status, depreciated_through, start_date)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_assets_assets_invoice_no
  ON assets_assets (lower(invoice_no))
  WHERE invoice_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_assets_assets_po_no
  ON assets_assets (lower(purchase_order_no))
  WHERE purchase_order_no IS NOT NULL;

-- 5. Asset attachments (1 primary image <= 2 MB + up to 5 PDFs <= 5 MB total enforced in service)
CREATE TABLE IF NOT EXISTS assets_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES assets_assets (id) ON DELETE CASCADE,
  kind varchar(16) NOT NULL CHECK (kind IN ('image', 'document')),
  file_name varchar(255) NOT NULL,
  mime_type varchar(100) NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  storage_key varchar(512) NOT NULL UNIQUE,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assets_attachments_mime_size_chk CHECK (
    (kind = 'image' AND mime_type IN ('image/jpeg', 'image/png', 'image/webp') AND size_bytes <= 2097152)
    OR (kind = 'document' AND mime_type = 'application/pdf' AND size_bytes <= 5242880)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_assets_attachments_primary_image
  ON assets_attachments (asset_id)
  WHERE kind = 'image';

CREATE INDEX IF NOT EXISTS idx_assets_attachments_asset_kind
  ON assets_attachments (asset_id, kind, created_at DESC);

-- 6. Append-only custody history (audit trail of custodian/zone assignments)
CREATE TABLE IF NOT EXISTS assets_custody_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES assets_assets (id),
  from_employee_id uuid, -- employees module (ADR 0091: no FK)
  to_employee_id uuid,   -- employees module (ADR 0091: no FK)
  from_zone_id uuid REFERENCES assets_zones (id),
  to_zone_id uuid REFERENCES assets_zones (id),
  changed_by uuid,
  note varchar(250),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assets_custody_history_asset_created
  ON assets_custody_history (asset_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_custody_history_to_employee
  ON assets_custody_history (to_employee_id, created_at DESC)
  WHERE to_employee_id IS NOT NULL;

DROP TRIGGER IF EXISTS assets_custody_history_immutable ON assets_custody_history;
CREATE TRIGGER assets_custody_history_immutable
  BEFORE UPDATE OR DELETE ON assets_custody_history
  FOR EACH ROW EXECUTE FUNCTION assets_append_only();
