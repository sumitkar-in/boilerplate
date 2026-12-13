-- The country whose jurisdiction list (rule data) the tax settings, party tax profiles and expense
-- counterparties are checked against. Null = free-text codes, as before. No CHECK: the list is rule data.
ALTER TABLE ac_tax_settings ADD COLUMN IF NOT EXISTS country char(2);
