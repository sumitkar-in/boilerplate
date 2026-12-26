-- Input tax credit given back or taken again: a record beside the append-only tax line (ADR 0141).
CREATE TABLE IF NOT EXISTS ac_itc_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_line_id uuid NOT NULL REFERENCES ac_tax_lines(id),
  kind varchar(8) NOT NULL CHECK (kind IN ('reversal', 'reclaim')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  reason varchar(200) NOT NULL,
  adjustment_date date NOT NULL,
  expense_ledger_id uuid NOT NULL REFERENCES ac_ledgers(id),
  draft_id uuid NOT NULL REFERENCES ac_voucher_drafts(id),
  created_by uuid NOT NULL,
  client_key varchar(128) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_itc_adjustments_line_idx
  ON ac_itc_adjustments (tax_line_id);
