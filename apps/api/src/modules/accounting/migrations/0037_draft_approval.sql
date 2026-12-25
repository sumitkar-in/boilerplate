-- ADR 0128: which voucher kinds need a second person before they post, and a removal waiting for one.
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS draft_approval_kinds text[] NOT NULL DEFAULT '{}'
  CHECK (draft_approval_kinds <@ ARRAY['journal', 'payment', 'receipt', 'contra']::text[]);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS draft_approval_pending jsonb;
