-- Foreign-currency documents on base-currency books (ADR 0129). Both tables are history: rows never change.
CREATE TABLE IF NOT EXISTS ac_fx_documents (
  voucher_id uuid PRIMARY KEY REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL,
  rate varchar(32) NOT NULL,
  foreign_minor bigint NOT NULL CHECK (foreign_minor > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_fx_settlements (
  voucher_id uuid PRIMARY KEY REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  bill_voucher_id uuid NOT NULL REFERENCES ac_fx_documents(voucher_id) ON DELETE RESTRICT,
  -- No foreign key: it would replace the append-only refusal on truncating allocations. Written in the same transaction.
  allocation_id uuid NOT NULL,
  currency char(3) NOT NULL,
  rate varchar(32) NOT NULL,
  foreign_minor bigint NOT NULL CHECK (foreign_minor > 0),
  idempotency_key varchar(160) NOT NULL UNIQUE,
  request_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_fx_settlements_bill_idx ON ac_fx_settlements (bill_voucher_id);

CREATE OR REPLACE FUNCTION ac_guard_fx() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'A foreign-currency record cannot be changed' USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_fx_documents_guard ON ac_fx_documents;
CREATE TRIGGER ac_fx_documents_guard BEFORE UPDATE OR DELETE ON ac_fx_documents
  FOR EACH ROW EXECUTE FUNCTION ac_guard_fx();
DROP TRIGGER IF EXISTS ac_fx_settlements_guard ON ac_fx_settlements;
CREATE TRIGGER ac_fx_settlements_guard BEFORE UPDATE OR DELETE ON ac_fx_settlements
  FOR EACH ROW EXECUTE FUNCTION ac_guard_fx();
