-- Line discounts, and itemised sales and purchase returns as new documents (ADR 0101). Posted rows are never edited.
ALTER TABLE retail_bill_lines ADD COLUMN IF NOT EXISTS discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0);
ALTER TABLE retail_purchase_lines ADD COLUMN IF NOT EXISTS discount_minor bigint NOT NULL DEFAULT 0 CHECK (discount_minor >= 0);
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS sales_return_prefix varchar(12) NOT NULL DEFAULT 'SR-';
ALTER TABLE retail_settings ADD COLUMN IF NOT EXISTS purchase_return_prefix varchar(12) NOT NULL DEFAULT 'PR-';

CREATE TABLE IF NOT EXISTS retail_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(8) NOT NULL CHECK (kind IN ('sale', 'purchase')),
  number varchar(64) NOT NULL UNIQUE,
  -- The bill (sale) or purchase entry (purchase) the goods came from.
  source_id uuid NOT NULL,
  source_number varchar(64) NOT NULL,
  return_date date NOT NULL,
  party_id uuid,
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  reason varchar(500) NOT NULL,
  voucher_id uuid NOT NULL,
  stock_document_id uuid,
  idempotency_key varchar(100) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT retail_returns_total CHECK (total_minor = subtotal_minor + tax_minor)
);
CREATE INDEX IF NOT EXISTS idx_retail_returns_source ON retail_returns (source_id);
CREATE INDEX IF NOT EXISTS idx_retail_returns_date ON retail_returns (kind, return_date);

CREATE TABLE IF NOT EXISTS retail_return_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL REFERENCES retail_returns (id) ON DELETE CASCADE,
  line_no integer NOT NULL,
  source_line_no integer NOT NULL,
  item_id uuid NOT NULL,
  lot_id uuid,
  quantity varchar(32) NOT NULL,
  net_minor bigint NOT NULL CHECK (net_minor >= 0),
  tax_minor bigint NOT NULL CHECK (tax_minor >= 0),
  UNIQUE (return_id, line_no)
);

-- Money handed back at the counter on a sales return.
CREATE TABLE IF NOT EXISTS retail_return_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL REFERENCES retail_returns (id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES retail_payment_modes (id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0)
);

DROP TRIGGER IF EXISTS retail_returns_guard ON retail_returns;
CREATE TRIGGER retail_returns_guard BEFORE UPDATE OR DELETE ON retail_returns
  FOR EACH ROW EXECUTE FUNCTION retail_guard();
DROP TRIGGER IF EXISTS retail_return_lines_guard ON retail_return_lines;
CREATE TRIGGER retail_return_lines_guard BEFORE UPDATE OR DELETE ON retail_return_lines
  FOR EACH ROW EXECUTE FUNCTION retail_guard();
