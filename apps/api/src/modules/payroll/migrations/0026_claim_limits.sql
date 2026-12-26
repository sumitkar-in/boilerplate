-- What may be claimed under a category, per claim and per calendar month. No limit unless set.
ALTER TABLE pr_claim_categories ADD COLUMN IF NOT EXISTS max_claim_minor bigint;
ALTER TABLE pr_claim_categories ADD COLUMN IF NOT EXISTS monthly_limit_minor bigint;
ALTER TABLE pr_claim_categories ADD COLUMN IF NOT EXISTS limit_currency char(3);
-- The month a claim counts against, in the company's time zone.
ALTER TABLE pr_claims ADD COLUMN IF NOT EXISTS claim_month char(7);
UPDATE pr_claims SET claim_month = to_char(created_at, 'YYYY-MM') WHERE claim_month IS NULL;
