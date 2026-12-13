-- Year-end close (ADR 0099). The fiscal year is a tenant setting; a close posts one closing journal per branch
-- that moves income and expense into retained earnings, then locks the year. Closing journals are flagged so
-- profit and loss can leave them out while the balance sheet and trial balance keep them.

ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS fiscal_year_start_month smallint NOT NULL DEFAULT 1
  CHECK (fiscal_year_start_month BETWEEN 1 AND 12);
ALTER TABLE ac_vouchers ADD COLUMN IF NOT EXISTS is_closing boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_ac_vouchers_closing ON ac_vouchers (voucher_date) WHERE is_closing;

CREATE TABLE IF NOT EXISTS ac_year_closes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year_start date NOT NULL,
  year_end date NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'closed', 'cancelled', 'reopened')),
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz,
  reopened_by uuid,
  reopened_at timestamptz,
  reopen_reason varchar(500),
  CONSTRAINT ac_year_closes_order CHECK (year_start <= year_end)
);
-- One live close per year: a cancelled or reopened one can be raised again.
CREATE UNIQUE INDEX IF NOT EXISTS uq_ac_year_closes_live ON ac_year_closes (year_end)
  WHERE status IN ('pending', 'closed');

-- The closing journals of a close (one per branch, and one for entries without a branch), and the reversals
-- that undid them when the year was reopened.
CREATE TABLE IF NOT EXISTS ac_year_close_vouchers (
  close_id uuid NOT NULL REFERENCES ac_year_closes (id),
  voucher_id uuid NOT NULL REFERENCES ac_vouchers (id),
  reversal_voucher_id uuid REFERENCES ac_vouchers (id),
  PRIMARY KEY (close_id, voucher_id)
);
