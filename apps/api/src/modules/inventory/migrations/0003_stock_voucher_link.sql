-- ADR 0098 (INV-4): a stock document that was journalled records the voucher it posted. Null for documents
-- posted before the link existed, or for tenants without Accounting.
ALTER TABLE iv_documents ADD COLUMN IF NOT EXISTS voucher_id uuid;
CREATE INDEX IF NOT EXISTS idx_iv_documents_voucher ON iv_documents (voucher_id) WHERE voucher_id IS NOT NULL;
