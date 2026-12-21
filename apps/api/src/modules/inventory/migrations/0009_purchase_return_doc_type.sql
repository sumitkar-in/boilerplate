-- Add purchase_return document type for item-level stock returns posted with accounting debit notes.
-- Reuses iv_documents and iv_stock_moves; only widens the type CHECK constraint and adds prefix PRN-.

ALTER TABLE iv_documents DROP CONSTRAINT IF EXISTS iv_documents_type_check;
ALTER TABLE iv_documents ADD CONSTRAINT iv_documents_type_check CHECK (type IN (
  'opening',
  'receipt',
  'issue',
  'consumption',
  'adjustment',
  'sales_return',
  'purchase_return',
  'transfer_dispatch',
  'transfer_receipt'
));

ALTER TABLE iv_settings ALTER COLUMN document_prefixes SET DEFAULT
  '{"opening":"OPN-","receipt":"RCP-","issue":"ISS-","consumption":"CON-","adjustment":"ADJ-","sales_return":"SRN-","purchase_return":"PRN-","transfer_dispatch":"TRD-","transfer_receipt":"TRR-"}';

UPDATE iv_settings
SET document_prefixes = jsonb_set(document_prefixes, '{purchase_return}', '"PRN-"', true)
WHERE NOT (document_prefixes ? 'purchase_return');
