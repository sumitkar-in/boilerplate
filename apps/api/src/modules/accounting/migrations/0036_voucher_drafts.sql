-- Voucher drafts (ADR 0128). Posted vouchers stay append-only; everything editable lives here until it is
-- posted through PostingService.
CREATE TABLE IF NOT EXISTS ac_voucher_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(16) NOT NULL CHECK (kind IN ('journal', 'payment', 'receipt', 'contra')),
  status varchar(16) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'rejected', 'failed', 'posted', 'cancelled')),
  voucher_date date NOT NULL,
  total_minor bigint NOT NULL CHECK (total_minor >= 0),
  currency char(3) NOT NULL,
  branch_id uuid,
  payload jsonb NOT NULL,
  created_by uuid NOT NULL,
  voucher_id uuid REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  approval_request_id uuid,
  failure_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'posted') = (voucher_id IS NOT NULL)),
  CHECK (status <> 'submitted' OR approval_request_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_voucher_drafts_voucher_uq ON ac_voucher_drafts (voucher_id) WHERE voucher_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ac_voucher_drafts_status_idx ON ac_voucher_drafts (status, created_at);

-- A posted or cancelled draft is history.
CREATE OR REPLACE FUNCTION ac_guard_voucher_draft() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.status IN ('posted', 'cancelled') THEN
    RAISE EXCEPTION 'Voucher draft % cannot be changed', OLD.id USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_voucher_drafts_guard ON ac_voucher_drafts;
CREATE TRIGGER ac_voucher_drafts_guard BEFORE UPDATE OR DELETE ON ac_voucher_drafts
  FOR EACH ROW EXECUTE FUNCTION ac_guard_voucher_draft();
