-- One live set-off per registration and month, and what was filed.
CREATE TABLE IF NOT EXISTS ac_gst_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gstin varchar(15) NOT NULL,
  period char(7) NOT NULL,
  liability jsonb NOT NULL,
  reverse_charge jsonb NOT NULL,
  credit_used jsonb NOT NULL,
  cash_minor bigint NOT NULL,
  charges_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  draft_id uuid NOT NULL REFERENCES ac_voucher_drafts(id),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_gst_settlements_period_idx
  ON ac_gst_settlements (gstin, period);
CREATE TABLE IF NOT EXISTS ac_gst_filings (
  gstin varchar(15) NOT NULL,
  period char(7) NOT NULL,
  return_type varchar(8) NOT NULL CHECK (return_type IN ('gstr1', 'gstr3b')),
  filed_on date NOT NULL,
  reference varchar(64),
  recorded_by uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (gstin, period, return_type)
);
