-- Warehouses, the stock ledger and count sheets (INV-3, ADR 0098). Documents and moves are append-only;
-- iv_stock_levels is derived from the moves by a trigger, so no writer can bypass it.

ALTER TABLE iv_settings ADD COLUMN IF NOT EXISTS currency char(3);
ALTER TABLE iv_settings ADD COLUMN IF NOT EXISTS allow_negative boolean NOT NULL DEFAULT false;
ALTER TABLE iv_settings ADD COLUMN IF NOT EXISTS rounding_mode varchar(16) NOT NULL DEFAULT 'HALF_EVEN';
ALTER TABLE iv_settings ADD COLUMN IF NOT EXISTS document_prefixes jsonb NOT NULL DEFAULT
  '{"opening":"OPN-","receipt":"RCP-","issue":"ISS-","consumption":"CON-","adjustment":"ADJ-","transfer_dispatch":"TRD-","transfer_receipt":"TRR-"}';

CREATE TABLE IF NOT EXISTS iv_warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  -- A core branch (ADR 0089), validated by the service: no foreign key across module boundaries.
  branch_id uuid,
  is_default boolean NOT NULL DEFAULT false,
  is_transit boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- The one in-transit warehouse belongs to no branch; every other warehouse to exactly one.
  CONSTRAINT iv_warehouses_branch CHECK (is_transit = (branch_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_warehouses_code ON iv_warehouses (lower(code));
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_warehouses_transit ON iv_warehouses (is_transit) WHERE is_transit;
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_warehouses_default ON iv_warehouses (branch_id) WHERE is_default;

CREATE TABLE IF NOT EXISTS iv_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type varchar(24) NOT NULL CHECK (type IN
    ('opening', 'receipt', 'issue', 'consumption', 'adjustment', 'transfer_dispatch', 'transfer_receipt')),
  number varchar(64) NOT NULL,
  document_date date NOT NULL,
  branch_id uuid,
  narration varchar(500),
  currency char(3) NOT NULL,
  source_type varchar(32),
  source_id uuid,
  idempotency_key varchar(100) NOT NULL,
  request_hash char(64) NOT NULL,
  reversal_of_id uuid REFERENCES iv_documents (id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_documents_number ON iv_documents (type, number);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_documents_key ON iv_documents (idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_documents_reversal ON iv_documents (reversal_of_id) WHERE reversal_of_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_iv_documents_date ON iv_documents (document_date, type);

CREATE TABLE IF NOT EXISTS iv_stock_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES iv_documents (id),
  line_no integer NOT NULL,
  item_id uuid NOT NULL REFERENCES iv_items (id),
  warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  qty_delta bigint NOT NULL,
  value_delta_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  move_date date NOT NULL,
  CONSTRAINT iv_stock_moves_not_empty CHECK (qty_delta <> 0 OR value_delta_minor <> 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_stock_moves_line ON iv_stock_moves (document_id, line_no);
CREATE INDEX IF NOT EXISTS idx_iv_stock_moves_item ON iv_stock_moves (item_id, warehouse_id, move_date);

CREATE TABLE IF NOT EXISTS iv_stock_levels (
  item_id uuid NOT NULL REFERENCES iv_items (id),
  warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  qty_on_hand bigint NOT NULL DEFAULT 0,
  value_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  PRIMARY KEY (item_id, warehouse_id)
);

CREATE OR REPLACE FUNCTION iv_apply_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE on_hand bigint;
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
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS iv_stock_moves_apply ON iv_stock_moves;
CREATE TRIGGER iv_stock_moves_apply AFTER INSERT ON iv_stock_moves
  FOR EACH ROW EXECUTE FUNCTION iv_apply_move();

CREATE OR REPLACE FUNCTION iv_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: correct with a reversal document', TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END $$;
DROP TRIGGER IF EXISTS iv_documents_immutable ON iv_documents;
CREATE TRIGGER iv_documents_immutable BEFORE UPDATE OR DELETE ON iv_documents
  FOR EACH ROW EXECUTE FUNCTION iv_append_only();
DROP TRIGGER IF EXISTS iv_stock_moves_immutable ON iv_stock_moves;
CREATE TRIGGER iv_stock_moves_immutable BEFORE UPDATE OR DELETE ON iv_stock_moves
  FOR EACH ROW EXECUTE FUNCTION iv_append_only();
DROP TRIGGER IF EXISTS iv_documents_no_truncate ON iv_documents;
CREATE TRIGGER iv_documents_no_truncate BEFORE TRUNCATE ON iv_documents
  FOR EACH STATEMENT EXECUTE FUNCTION iv_append_only();
DROP TRIGGER IF EXISTS iv_stock_moves_no_truncate ON iv_stock_moves;
CREATE TRIGGER iv_stock_moves_no_truncate BEFORE TRUNCATE ON iv_stock_moves
  FOR EACH STATEMENT EXECUTE FUNCTION iv_append_only();

-- A count sheet is a working paper: editable until posted, then fixed.
CREATE TABLE IF NOT EXISTS iv_count_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  sheet_date date NOT NULL,
  narration varchar(500),
  status varchar(8) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'posted')),
  document_id uuid REFERENCES iv_documents (id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_iv_count_sheets_warehouse ON iv_count_sheets (warehouse_id, sheet_date);

CREATE TABLE IF NOT EXISTS iv_count_lines (
  sheet_id uuid NOT NULL REFERENCES iv_count_sheets (id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES iv_items (id),
  system_qty bigint NOT NULL,
  counted_qty bigint CHECK (counted_qty >= 0),
  PRIMARY KEY (sheet_id, item_id)
);

CREATE OR REPLACE FUNCTION iv_count_sheet_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'iv_count_sheets' THEN
    IF OLD.status = 'posted' THEN
      RAISE EXCEPTION 'a posted count sheet cannot change' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM iv_count_sheets s WHERE s.id = OLD.sheet_id AND s.status = 'posted') THEN
    RAISE EXCEPTION 'a posted count sheet cannot change' USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS iv_count_sheets_fixed ON iv_count_sheets;
CREATE TRIGGER iv_count_sheets_fixed BEFORE UPDATE OR DELETE ON iv_count_sheets
  FOR EACH ROW EXECUTE FUNCTION iv_count_sheet_fixed();
DROP TRIGGER IF EXISTS iv_count_lines_fixed ON iv_count_lines;
CREATE TRIGGER iv_count_lines_fixed BEFORE UPDATE OR DELETE ON iv_count_lines
  FOR EACH ROW EXECUTE FUNCTION iv_count_sheet_fixed();
