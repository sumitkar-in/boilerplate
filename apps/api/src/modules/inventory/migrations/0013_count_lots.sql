-- ADR 0126: a count of a tracked item is made unit by unit (or batch by batch); the line is their sum.
CREATE TABLE IF NOT EXISTS iv_count_lots (
  sheet_id uuid NOT NULL REFERENCES iv_count_sheets (id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES iv_items (id),
  lot_id uuid NOT NULL REFERENCES iv_lots (id),
  system_qty bigint NOT NULL,
  counted_qty bigint CHECK (counted_qty >= 0),
  PRIMARY KEY (sheet_id, lot_id)
);
