-- An issued IRN can be cancelled. It stays on record: the same document number cannot get another.
ALTER TABLE ac_einvoices ADD COLUMN IF NOT EXISTS cancel_reason varchar(2);
ALTER TABLE ac_einvoices ADD COLUMN IF NOT EXISTS cancel_remarks varchar(100);
ALTER TABLE ac_einvoices DROP CONSTRAINT IF EXISTS ac_einvoices_status_check;
ALTER TABLE ac_einvoices ADD CONSTRAINT ac_einvoices_status_check
  CHECK (status IN ('pending', 'generated', 'failed', 'cancelled'));
