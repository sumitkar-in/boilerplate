-- The amount tax was actually worked out on: after a catch-up it is more than the document's own amount.
ALTER TABLE ac_withholding_entries ADD COLUMN liable_base_minor bigint NOT NULL DEFAULT 0;
UPDATE ac_withholding_entries SET liable_base_minor = base_minor WHERE amount_minor > 0;
