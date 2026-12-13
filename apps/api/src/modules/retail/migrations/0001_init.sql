-- Retail (simplified): counter bills, purchase entries and goods received notes. Bills and purchases post to
-- Accounting and move stock in the same transaction (ADR 0101). Money is bigint minor units.

CREATE TABLE IF NOT EXISTS retail_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  -- The ledger every bill line credits; tax goes to the tax ledgers of the tax plan.
  sales_ledger_id uuid,
  -- The warehouse the counter sells from when a bill does not name one.
  default_warehouse_id uuid,
  -- The one rounding point of a line amount; the default is declared here, once.
  rounding_mode varchar(12) NOT NULL DEFAULT 'HALF_UP'
    CHECK (rounding_mode IN ('HALF_UP','HALF_EVEN','HALF_DOWN','UP','DOWN')),
  bill_prefix varchar(12) NOT NULL DEFAULT 'BILL-',
  purchase_prefix varchar(12) NOT NULL DEFAULT 'PUR-',
  grn_prefix varchar(12) NOT NULL DEFAULT 'GRN-',
  code_padding integer NOT NULL DEFAULT 6 CHECK (code_padding BETWEEN 1 AND 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Cash, card, UPI and so on: a tenant list, each with the ledger the money lands in.
CREATE TABLE IF NOT EXISTS retail_payment_modes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  ledger_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_payment_modes_code ON retail_payment_modes (lower(code));

CREATE TABLE IF NOT EXISTS retail_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number varchar(64) NOT NULL UNIQUE,
  bill_date date NOT NULL,
  branch_id uuid, -- no foreign key (ADR 0091): taken from the warehouse
  warehouse_id uuid NOT NULL,
  party_id uuid,
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  status varchar(10) NOT NULL DEFAULT 'posted' CHECK (status IN ('posted', 'returned')),
  voucher_id uuid NOT NULL,
  stock_document_id uuid,
  returned_on date,
  return_reason varchar(500),
  return_voucher_id uuid,
  return_stock_document_id uuid,
  idempotency_key varchar(100) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT retail_bills_total CHECK (total_minor = subtotal_minor + tax_minor),
  CONSTRAINT retail_bills_return CHECK (
    (status = 'posted' AND return_voucher_id IS NULL) OR (status = 'returned' AND return_voucher_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_retail_bills_date ON retail_bills (bill_date);

CREATE TABLE IF NOT EXISTS retail_bill_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES retail_bills (id) ON DELETE CASCADE,
  line_no integer NOT NULL,
  item_id uuid NOT NULL,
  -- Quantity as the exact decimal the cashier entered (the unit decides the scale).
  quantity varchar(32) NOT NULL,
  unit_price_minor bigint NOT NULL CHECK (unit_price_minor >= 0),
  tax_code_id uuid,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  UNIQUE (bill_id, line_no)
);

CREATE TABLE IF NOT EXISTS retail_bill_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES retail_bills (id) ON DELETE CASCADE,
  mode_id uuid NOT NULL REFERENCES retail_payment_modes (id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0)
);

CREATE TABLE IF NOT EXISTS retail_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number varchar(64) NOT NULL UNIQUE,
  supplier_bill_no varchar(64) NOT NULL,
  purchase_date date NOT NULL,
  party_id uuid NOT NULL,
  branch_id uuid,
  currency char(3) NOT NULL,
  subtotal_minor bigint NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor bigint NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  status varchar(16) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partly_received', 'received')),
  voucher_id uuid NOT NULL,
  idempotency_key varchar(100) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT retail_purchases_total CHECK (total_minor = subtotal_minor + tax_minor)
);
-- A supplier's bill number is used once per supplier.
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_purchases_supplier_bill
  ON retail_purchases (party_id, lower(supplier_bill_no));

CREATE TABLE IF NOT EXISTS retail_purchase_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES retail_purchases (id) ON DELETE CASCADE,
  line_no integer NOT NULL,
  item_id uuid NOT NULL,
  quantity varchar(32) NOT NULL,
  unit_cost_minor bigint NOT NULL CHECK (unit_cost_minor >= 0),
  tax_code_id uuid,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
  received_quantity varchar(32) NOT NULL DEFAULT '0',
  UNIQUE (purchase_id, line_no)
);

CREATE TABLE IF NOT EXISTS retail_grns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number varchar(64) NOT NULL UNIQUE,
  purchase_id uuid NOT NULL REFERENCES retail_purchases (id),
  warehouse_id uuid NOT NULL,
  receipt_date date NOT NULL,
  stock_document_id uuid NOT NULL,
  idempotency_key varchar(100) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS retail_grn_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_id uuid NOT NULL REFERENCES retail_grns (id) ON DELETE CASCADE,
  purchase_line_id uuid NOT NULL REFERENCES retail_purchase_lines (id),
  item_id uuid NOT NULL,
  quantity varchar(32) NOT NULL
);

-- Posted bills, purchases and GRNs are history: a bill is returned, never edited or removed; the rest never change
-- except a purchase's receiving progress and a bill's return fields.
CREATE OR REPLACE FUNCTION retail_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION '% is append-only (delete refused)', TG_TABLE_NAME;
  END IF;
  IF TG_TABLE_NAME = 'retail_bills' AND (
       NEW.number IS DISTINCT FROM OLD.number OR NEW.total_minor IS DISTINCT FROM OLD.total_minor
       OR NEW.subtotal_minor IS DISTINCT FROM OLD.subtotal_minor OR NEW.tax_minor IS DISTINCT FROM OLD.tax_minor
       OR NEW.voucher_id IS DISTINCT FROM OLD.voucher_id OR NEW.bill_date IS DISTINCT FROM OLD.bill_date
       OR (OLD.status = 'returned')) THEN
    RAISE EXCEPTION 'A posted bill can only be returned, once';
  END IF;
  IF TG_TABLE_NAME <> 'retail_bills' THEN
    RAISE EXCEPTION '% is append-only (update refused)', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS retail_bills_guard ON retail_bills;
CREATE TRIGGER retail_bills_guard BEFORE UPDATE OR DELETE ON retail_bills
  FOR EACH ROW EXECUTE FUNCTION retail_guard();
DROP TRIGGER IF EXISTS retail_grns_guard ON retail_grns;
CREATE TRIGGER retail_grns_guard BEFORE UPDATE OR DELETE ON retail_grns
  FOR EACH ROW EXECUTE FUNCTION retail_guard();
