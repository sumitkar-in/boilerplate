-- Why a note was raised, and which item of the corrected document each of its items takes back.
ALTER TABLE ac_tax_documents ADD COLUMN IF NOT EXISTS reason varchar(24)
  CHECK (reason IS NULL OR reason IN
    ('return', 'discount', 'rate_difference', 'quality', 'quantity', 'price'));
ALTER TABLE ac_tax_document_items ADD COLUMN IF NOT EXISTS original_item_no integer;
CREATE INDEX IF NOT EXISTS ac_tax_documents_original_idx ON ac_tax_documents (original_voucher_id);
