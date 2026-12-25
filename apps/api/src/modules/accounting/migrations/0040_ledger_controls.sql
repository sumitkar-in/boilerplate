-- What a ledger will take. Every default leaves existing ledgers posting exactly as before.
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS description varchar(500);
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS gst_applicable boolean NOT NULL DEFAULT false;
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS tds_applicable boolean NOT NULL DEFAULT false;
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS requires_cost_centre boolean NOT NULL DEFAULT false;
ALTER TABLE ac_ledgers ADD COLUMN IF NOT EXISTS requires_branch boolean NOT NULL DEFAULT false;
