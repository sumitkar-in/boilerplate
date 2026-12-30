-- 'export_without_tax' is 18 letters: an export under a letter of undertaking could not be posted at all.
ALTER TABLE ac_tax_documents ALTER COLUMN supply_category TYPE varchar(24);
