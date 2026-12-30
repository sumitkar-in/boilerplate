-- Sales and purchase invoices, and reversals, can wait for a second person like every other entry (ADR 0128).
ALTER TABLE ac_voucher_drafts DROP CONSTRAINT IF EXISTS ac_voucher_drafts_kind_check;
ALTER TABLE ac_voucher_drafts ADD CONSTRAINT ac_voucher_drafts_kind_check
  CHECK (kind IN ('journal', 'payment', 'receipt', 'contra', 'credit_note', 'debit_note', 'write_off', 'expense', 'income', 'sales', 'purchase', 'reversal'));
ALTER TABLE ac_settings DROP CONSTRAINT IF EXISTS ac_settings_draft_approval_kinds_check;
ALTER TABLE ac_settings ADD CONSTRAINT ac_settings_draft_approval_kinds_check
  CHECK (draft_approval_kinds <@ ARRAY['journal', 'payment', 'receipt', 'contra', 'credit_note', 'debit_note', 'expense', 'income', 'sales', 'purchase', 'reversal']::text[]);
