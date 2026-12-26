-- What a product allows, and whether a loan of it waits for approval before it is paid out.
ALTER TABLE ln_products ADD COLUMN IF NOT EXISTS requires_approval boolean NOT NULL DEFAULT false;
ALTER TABLE ln_products ADD COLUMN IF NOT EXISTS max_principal_minor bigint;
ALTER TABLE ln_products ADD COLUMN IF NOT EXISTS max_principal_currency char(3);
ALTER TABLE ln_products ADD COLUMN IF NOT EXISTS max_open_per_employee integer;
-- Null for a loan that needs none.
ALTER TABLE ln_accounts ADD COLUMN IF NOT EXISTS approval_status varchar(8);
