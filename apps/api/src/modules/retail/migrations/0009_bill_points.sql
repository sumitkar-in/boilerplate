-- Kept on the bill so a reissue can tell points from a plain discount.
ALTER TABLE retail_bills ADD COLUMN redeemed_points integer NOT NULL DEFAULT 0;
ALTER TABLE retail_bills ADD COLUMN redeemed_minor bigint NOT NULL DEFAULT 0;
