-- 0008 narrowed this to ten characters, too short for 'reimbursement'.
ALTER TABLE pr_adjustments ALTER COLUMN kind TYPE varchar(16);
-- What produced an adjustment, so a replayed decision or a double click cannot pay twice.
ALTER TABLE pr_adjustments ADD COLUMN IF NOT EXISTS source varchar(16);
ALTER TABLE pr_adjustments ADD COLUMN IF NOT EXISTS source_id varchar(96);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_adjustments_source ON pr_adjustments (source, source_id) WHERE source IS NOT NULL;
