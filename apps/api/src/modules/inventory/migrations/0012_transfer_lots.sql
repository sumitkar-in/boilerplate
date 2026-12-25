-- ADR 0126: a transfer of a tracked item names its units or batches. The line stays the sum of them.
CREATE TABLE IF NOT EXISTS iv_transfer_lots (
  transfer_id uuid NOT NULL,
  item_id uuid NOT NULL,
  lot_id uuid NOT NULL REFERENCES iv_lots (id),
  qty_sent bigint NOT NULL CHECK (qty_sent > 0),
  qty_received bigint NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  qty_short bigint NOT NULL DEFAULT 0 CHECK (qty_short >= 0),
  value_sent_minor bigint NOT NULL CHECK (value_sent_minor >= 0),
  value_released_minor bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (transfer_id, lot_id),
  FOREIGN KEY (transfer_id, item_id) REFERENCES iv_transfer_lines (transfer_id, item_id),
  CONSTRAINT iv_transfer_lots_cap CHECK (qty_received + qty_short <= qty_sent),
  CONSTRAINT iv_transfer_lots_value CHECK (value_released_minor >= 0 AND value_released_minor <= value_sent_minor)
);
