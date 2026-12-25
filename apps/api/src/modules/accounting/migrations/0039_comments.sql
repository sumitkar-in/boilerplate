-- Comments on vouchers and voucher drafts. A comment is part of the record: it is never edited or removed.
CREATE TABLE IF NOT EXISTS ac_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type varchar(16) NOT NULL CHECK (subject_type IN ('voucher', 'voucher-draft')),
  subject_id uuid NOT NULL,
  body varchar(2000) NOT NULL,
  author_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_comments_subject_idx ON ac_comments (subject_type, subject_id, created_at);

CREATE OR REPLACE FUNCTION ac_guard_comment() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Comment % is part of the record and cannot be changed', OLD.id USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_comments_guard ON ac_comments;
CREATE TRIGGER ac_comments_guard BEFORE UPDATE OR DELETE ON ac_comments
  FOR EACH ROW EXECUTE FUNCTION ac_guard_comment();
