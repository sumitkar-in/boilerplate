-- The sub-jurisdiction a branch is registered in for tax (an Indian GST state code, for example).
ALTER TABLE branches ADD COLUMN IF NOT EXISTS jurisdiction_code varchar(32);
