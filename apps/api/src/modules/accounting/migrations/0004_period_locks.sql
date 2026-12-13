-- T-173: period locks. The books are locked through a date: no voucher may be dated on or before it.
-- The lock lives on the single ac_settings row, so a lock change and an in-flight posting serialise on that
-- row (posting reads it FOR SHARE, a change updates it). Every change is also appended to ac_period_lock_log.
-- The posting rule is enforced by a trigger; the log is written by the service in the same transaction as the
-- change, so a raw UPDATE of ac_settings.locked_through would bypass the log (not the posting rule).

ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS locked_through date;

CREATE TABLE IF NOT EXISTS ac_period_lock_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  previous_locked_through date,
  locked_through date,
  reason varchar(500) NOT NULL DEFAULT '',
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_period_lock_log_created_idx ON ac_period_lock_log (created_at DESC);

CREATE OR REPLACE FUNCTION ac_block_log_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'The period lock log is append-only: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_period_lock_log_immutable ON ac_period_lock_log;
CREATE TRIGGER ac_period_lock_log_immutable BEFORE UPDATE OR DELETE ON ac_period_lock_log
  FOR EACH ROW EXECUTE FUNCTION ac_block_log_mutation();
DROP TRIGGER IF EXISTS ac_period_lock_log_no_truncate ON ac_period_lock_log;
CREATE TRIGGER ac_period_lock_log_no_truncate BEFORE TRUNCATE ON ac_period_lock_log
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_log_mutation();

-- A voucher dated on or before the lock date is rejected, even when the service is bypassed.
CREATE OR REPLACE FUNCTION ac_check_open_period() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE locked date;
BEGIN
  SELECT locked_through INTO locked FROM ac_settings WHERE id FOR SHARE;
  IF locked IS NOT NULL AND NEW.voucher_date <= locked THEN
    RAISE EXCEPTION 'The books are locked through %: a voucher cannot be dated %', locked, NEW.voucher_date
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_vouchers_open_period ON ac_vouchers;
CREATE TRIGGER ac_vouchers_open_period BEFORE INSERT ON ac_vouchers
  FOR EACH ROW EXECUTE FUNCTION ac_check_open_period();
