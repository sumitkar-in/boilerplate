-- Supporting documents of vouchers and voucher drafts. A file is never edited, and once its draft has been
-- submitted or posted (or the file sits on a voucher) it is never removed.
CREATE TABLE IF NOT EXISTS ac_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type varchar(16) NOT NULL CHECK (subject_type IN ('voucher', 'voucher-draft')),
  subject_id uuid NOT NULL,
  file_name varchar(255) NOT NULL,
  mime_type varchar(100) NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  storage_key varchar(512) NOT NULL,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_attachments_subject_idx ON ac_attachments (subject_type, subject_id, created_at);

CREATE OR REPLACE FUNCTION ac_guard_attachment() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.subject_type = 'voucher-draft' AND EXISTS (
    SELECT 1 FROM ac_voucher_drafts d
    WHERE d.id = OLD.subject_id AND d.status IN ('draft', 'rejected', 'failed')
  ) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Attachment % is part of the record and cannot be changed', OLD.id USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_attachments_guard ON ac_attachments;
CREATE TRIGGER ac_attachments_guard BEFORE UPDATE OR DELETE ON ac_attachments
  FOR EACH ROW EXECUTE FUNCTION ac_guard_attachment();
