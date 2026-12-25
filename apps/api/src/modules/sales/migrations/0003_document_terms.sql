-- Terms printed on quotations, orders and the other documents (14.7).
ALTER TABLE sales_settings ADD COLUMN IF NOT EXISTS document_terms varchar(2000);
