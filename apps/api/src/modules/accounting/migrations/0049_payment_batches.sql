-- Supplier payments approved together and paid through a bank file (ADR 0139). Money is posted only when the
-- payment is confirmed.
CREATE TABLE IF NOT EXISTS ac_payment_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  planned_date date NOT NULL,
  money_ledger_id uuid NOT NULL REFERENCES ac_ledgers(id),
  currency char(3) NOT NULL,
  branch_id uuid,
  status varchar(12) NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'approved', 'exported', 'paid', 'cancelled')),
  total_minor bigint NOT NULL CHECK (total_minor > 0),
  created_by uuid NOT NULL,
  approved_by uuid,
  paid_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_by IS NULL OR approved_by <> created_by),
  CHECK (status NOT IN ('approved', 'exported', 'paid') OR approved_by IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ac_payment_batches_status_idx ON ac_payment_batches (status, created_at);

CREATE TABLE IF NOT EXISTS ac_payment_batch_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES ac_payment_batches(id),
  bill_id uuid NOT NULL REFERENCES ac_bills(id),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  status varchar(8) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  voucher_id uuid REFERENCES ac_vouchers(id),
  UNIQUE (batch_id, bill_id)
);
CREATE INDEX IF NOT EXISTS ac_payment_batch_lines_bill_idx ON ac_payment_batch_lines (bill_id);
