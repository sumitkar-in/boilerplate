-- INV-5: transfers between warehouses in two steps. Dispatch moves stock into the in-transit warehouse at the
-- source's average cost; each goods received note (GRN) moves it on to the destination, with any shortage
-- written off. The transfer row and its lines are working state; the stock documents they point at are not.

CREATE TABLE IF NOT EXISTS iv_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number varchar(64) NOT NULL,
  from_warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  to_warehouse_id uuid NOT NULL REFERENCES iv_warehouses (id),
  from_branch_id uuid NOT NULL,
  to_branch_id uuid NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'dispatched'
    CHECK (status IN ('dispatched', 'partially_received', 'received')),
  narration varchar(500),
  dispatch_document_id uuid NOT NULL REFERENCES iv_documents (id),
  dispatch_date date NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iv_transfers_distinct CHECK (from_warehouse_id <> to_warehouse_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_transfers_number ON iv_transfers (number);
CREATE INDEX IF NOT EXISTS idx_iv_transfers_status ON iv_transfers (status, dispatch_date);

CREATE TABLE IF NOT EXISTS iv_transfer_lines (
  transfer_id uuid NOT NULL REFERENCES iv_transfers (id),
  item_id uuid NOT NULL REFERENCES iv_items (id),
  qty_sent bigint NOT NULL CHECK (qty_sent > 0),
  qty_received bigint NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  qty_short bigint NOT NULL DEFAULT 0 CHECK (qty_short >= 0),
  value_sent_minor bigint NOT NULL CHECK (value_sent_minor >= 0),
  value_released_minor bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (transfer_id, item_id),
  CONSTRAINT iv_transfer_lines_cap CHECK (qty_received + qty_short <= qty_sent),
  CONSTRAINT iv_transfer_lines_value CHECK (value_released_minor >= 0 AND value_released_minor <= value_sent_minor)
);

-- One row per dispatch and per GRN, never changed.
CREATE TABLE IF NOT EXISTS iv_transfer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES iv_transfers (id),
  status varchar(20) NOT NULL,
  document_id uuid NOT NULL REFERENCES iv_documents (id),
  reason varchar(500),
  actor uuid,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_iv_transfer_events_transfer ON iv_transfer_events (transfer_id, at);
DROP TRIGGER IF EXISTS iv_transfer_events_immutable ON iv_transfer_events;
CREATE TRIGGER iv_transfer_events_immutable BEFORE UPDATE OR DELETE ON iv_transfer_events
  FOR EACH ROW EXECUTE FUNCTION iv_append_only();
DROP TRIGGER IF EXISTS iv_transfer_events_no_truncate ON iv_transfer_events;
CREATE TRIGGER iv_transfer_events_no_truncate BEFORE TRUNCATE ON iv_transfer_events
  FOR EACH STATEMENT EXECUTE FUNCTION iv_append_only();
