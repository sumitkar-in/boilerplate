-- Add sales_return document type for item-level stock returns posted with accounting credit notes.
-- Reuses the existing iv_documents and iv_stock_moves tables; only widens the type CHECK constraint
-- and adds the default prefix SRN-.

ALTER TABLE iv_documents DROP CONSTRAINT IF EXISTS iv_documents_type_check;
ALTER TABLE iv_documents ADD CONSTRAINT iv_documents_type_check CHECK (type IN (
  'opening',
  'receipt',
  'issue',
  'consumption',
  'adjustment',
  'sales_return',
  'transfer_dispatch',
  'transfer_receipt'
));

ALTER TABLE iv_settings ALTER COLUMN document_prefixes SET DEFAULT
  '{"opening":"OPN-","receipt":"RCP-","issue":"ISS-","consumption":"CON-","adjustment":"ADJ-","sales_return":"SRN-","transfer_dispatch":"TRD-","transfer_receipt":"TRR-"}';

UPDATE iv_settings
SET document_prefixes = jsonb_set(document_prefixes, '{sales_return}', '"SRN-"', true)
WHERE NOT (document_prefixes ? 'sales_return');
