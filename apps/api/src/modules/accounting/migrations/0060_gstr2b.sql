-- Supplier documents as the recipient's GSTR-2B shows them, imported per registration and month.
CREATE TABLE IF NOT EXISTS ac_gstr2b_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gstin varchar(15) NOT NULL,
  period char(7) NOT NULL,
  supplier_gstin varchar(15) NOT NULL,
  document_type varchar(16) NOT NULL,
  document_no varchar(64) NOT NULL,
  document_key varchar(64) NOT NULL,
  document_date date NOT NULL,
  taxable_minor bigint NOT NULL,
  igst_minor bigint NOT NULL,
  cgst_minor bigint NOT NULL,
  sgst_minor bigint NOT NULL,
  cess_minor bigint NOT NULL,
  itc_available boolean NOT NULL DEFAULT true,
  currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ac_gstr2b_lines_once
    UNIQUE (gstin, period, supplier_gstin, document_type, document_key)
);
