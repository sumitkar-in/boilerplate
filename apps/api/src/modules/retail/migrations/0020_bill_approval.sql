-- Invoice approval (11.6): bills at or above this need approval. Empty means no limit.
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS approval_above_minor bigint;
