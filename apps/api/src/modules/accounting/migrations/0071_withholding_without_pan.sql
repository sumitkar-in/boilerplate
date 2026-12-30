-- The rate when the other side has given no PAN, and the unit the tax is rounded to (100 = a whole rupee).
ALTER TABLE ac_withholding_sections ADD COLUMN IF NOT EXISTS no_pan_rate_bp integer
  CHECK (no_pan_rate_bp IS NULL OR (no_pan_rate_bp >= rate_bp AND no_pan_rate_bp <= 10000));
ALTER TABLE ac_withholding_sections ADD COLUMN IF NOT EXISTS round_to_minor bigint NOT NULL DEFAULT 1
  CHECK (round_to_minor > 0);
