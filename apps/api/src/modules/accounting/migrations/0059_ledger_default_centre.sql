-- Cost centre offered on a new voucher line of this ledger.
ALTER TABLE ac_ledgers
  ADD COLUMN IF NOT EXISTS default_cost_centre_id uuid
    REFERENCES ac_cost_centres(id) ON DELETE SET NULL;
