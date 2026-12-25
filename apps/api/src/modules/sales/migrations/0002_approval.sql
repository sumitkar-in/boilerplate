-- The approval request that stands for this document as it now reads (11.6).
ALTER TABLE sales_documents ADD COLUMN IF NOT EXISTS approval_request_id uuid;
