-- What the receipt and invoice print (14.5, 14.7, 14.8, 14.9).
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS receipt_show_logo boolean NOT NULL DEFAULT true;
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS receipt_terms varchar(500);
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS signatory_name varchar(80);
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS signature_image text;
