-- A draft may hold a credit note, debit note or write-off as well as a plain voucher.
ALTER TABLE ac_voucher_drafts DROP CONSTRAINT IF EXISTS ac_voucher_drafts_kind_check;
ALTER TABLE ac_voucher_drafts ADD CONSTRAINT ac_voucher_drafts_kind_check
  CHECK (kind IN ('journal', 'payment', 'receipt', 'contra', 'credit_note', 'debit_note', 'write_off'));
ALTER TABLE ac_settings DROP CONSTRAINT IF EXISTS ac_settings_draft_approval_kinds_check;
ALTER TABLE ac_settings ADD CONSTRAINT ac_settings_draft_approval_kinds_check
  CHECK (draft_approval_kinds <@ ARRAY['journal', 'payment', 'receipt', 'contra', 'credit_note', 'debit_note']::text[]);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS bad_debt_ledger_id uuid REFERENCES ac_ledgers(id);
