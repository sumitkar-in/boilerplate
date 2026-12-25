ALTER TABLE ac_tax_documents ADD COLUMN document_no varchar(64);
CREATE INDEX IF NOT EXISTS ac_tax_documents_period_idx ON ac_tax_documents (seller_gstin, document_date);
-- A reverse-charge liability may have its own ledger.
ALTER TABLE ac_tax_ledger_map DROP CONSTRAINT IF EXISTS ac_tax_ledger_map_direction_check;
ALTER TABLE ac_tax_ledger_map DROP CONSTRAINT IF EXISTS ac_tax_ledger_map_check;
ALTER TABLE ac_tax_ledger_map ADD CONSTRAINT ac_tax_ledger_map_direction_check
  CHECK (direction IN ('output', 'input', 'reverse'));
ALTER TABLE ac_tax_ledger_map ADD CONSTRAINT ac_tax_ledger_map_check
  CHECK ((direction IN ('output', 'reverse') AND treatment = 'payable') OR (direction = 'input' AND treatment <> 'payable'));
-- A party outside India has no state.
ALTER TABLE ac_party_tax_profiles ALTER COLUMN jurisdiction_code DROP NOT NULL;
