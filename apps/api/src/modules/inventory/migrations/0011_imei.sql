-- A dual SIM phone has two IMEIs. The first is the lot number; the second is kept beside it (ADR 0126).
ALTER TABLE iv_lots ADD COLUMN IF NOT EXISTS imei2 varchar(15);
CREATE UNIQUE INDEX IF NOT EXISTS uq_iv_lots_imei2 ON iv_lots (imei2) WHERE imei2 IS NOT NULL;
-- A scan looks a unit up by its number alone, without knowing the item.
CREATE INDEX IF NOT EXISTS idx_iv_lots_no ON iv_lots (lower(lot_no));
