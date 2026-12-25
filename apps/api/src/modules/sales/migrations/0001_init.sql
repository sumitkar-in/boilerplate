-- Sales documents (quotation, proforma, sales order, delivery challan, purchase order) and recurring invoices.
-- None of these posts to the books: a bill or purchase made from one does (ADR 0109).

CREATE TABLE IF NOT EXISTS sales_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  quotation_prefix varchar(8) NOT NULL DEFAULT 'QT-',
  proforma_prefix varchar(8) NOT NULL DEFAULT 'PI-',
  sales_order_prefix varchar(8) NOT NULL DEFAULT 'SO-',
  delivery_challan_prefix varchar(8) NOT NULL DEFAULT 'DC-',
  purchase_order_prefix varchar(8) NOT NULL DEFAULT 'PO-',
  code_padding integer NOT NULL DEFAULT 6 CHECK (code_padding BETWEEN 1 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(20) NOT NULL CHECK (kind IN ('quotation', 'proforma', 'sales_order', 'delivery_challan', 'purchase_order')),
  number varchar(64) NOT NULL UNIQUE,
  document_date date NOT NULL,
  valid_until date,
  party_id uuid,
  branch_id uuid,
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  bill_discount_minor bigint NOT NULL DEFAULT 0,
  price_inclusive boolean NOT NULL DEFAULT false,
  lines jsonb NOT NULL,
  notes varchar(1000),
  status varchar(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'converted', 'cancelled')),
  source_id uuid,
  converted_to_kind varchar(20),
  converted_to_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sales_documents_kind ON sales_documents (kind, document_date);

CREATE TABLE IF NOT EXISTS sales_recurring (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  party_id uuid NOT NULL,
  branch_id uuid,
  frequency varchar(8) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  start_date date NOT NULL,
  next_date date NOT NULL,
  end_date date,
  runs integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  lines jsonb NOT NULL,
  price_inclusive boolean NOT NULL DEFAULT false,
  last_bill_id uuid,
  last_error varchar(500),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
