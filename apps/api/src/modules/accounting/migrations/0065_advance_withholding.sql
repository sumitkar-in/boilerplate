ALTER TABLE ac_withholding_entries ADD COLUMN IF NOT EXISTS on_advance boolean NOT NULL DEFAULT false;
ALTER TABLE ac_withholding_entries ADD COLUMN IF NOT EXISTS advance_offset_minor bigint NOT NULL DEFAULT 0;
