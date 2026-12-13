-- Period locks with a from and a to date. A range locks every voucher date in [from_date, to_date]; ranges
-- may not overlap while active. A lock is never deleted: unlocking stamps unlocked_at/by and a reason, so the
-- table is its own history. The posting rule is a trigger (service bypass cannot post into a locked range).
-- A lock change takes the ac_settings row FOR UPDATE and postings read it FOR SHARE, so a lock and an
-- in-flight posting serialise exactly like the through-date lock in 0004.

CREATE TABLE IF NOT EXISTS ac_period_locks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_date date NOT NULL,
  to_date date NOT NULL,
  reason varchar(500) NOT NULL DEFAULT '',
  locked_by uuid,
  locked_at timestamptz NOT NULL DEFAULT now(),
  unlocked_at timestamptz,
  unlocked_by uuid,
  unlock_reason varchar(500),
  CONSTRAINT ac_period_locks_order CHECK (from_date <= to_date),
  CONSTRAINT ac_period_locks_unlock_pair CHECK ((unlocked_at IS NULL) = (unlock_reason IS NULL)),
  CONSTRAINT ac_period_locks_no_overlap EXCLUDE USING gist
    (daterange(from_date, to_date, '[]') WITH &&) WHERE (unlocked_at IS NULL)
);
CREATE INDEX IF NOT EXISTS ac_period_locks_active_idx ON ac_period_locks (from_date, to_date) WHERE unlocked_at IS NULL;

-- Only the unlock columns may change, once; nothing is deleted.
CREATE OR REPLACE FUNCTION ac_guard_period_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.unlocked_at IS NULL
       AND NEW.unlocked_at IS NOT NULL
       AND NEW.id = OLD.id AND NEW.from_date = OLD.from_date AND NEW.to_date = OLD.to_date
       AND NEW.reason = OLD.reason AND NEW.locked_by IS NOT DISTINCT FROM OLD.locked_by
       AND NEW.locked_at = OLD.locked_at THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Period locks cannot be changed or deleted, only unlocked once: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_period_locks_guard ON ac_period_locks;
CREATE TRIGGER ac_period_locks_guard BEFORE UPDATE OR DELETE ON ac_period_locks
  FOR EACH ROW EXECUTE FUNCTION ac_guard_period_lock();
DROP TRIGGER IF EXISTS ac_period_locks_no_truncate ON ac_period_locks;
CREATE TRIGGER ac_period_locks_no_truncate BEFORE TRUNCATE ON ac_period_locks
  FOR EACH STATEMENT EXECUTE FUNCTION ac_guard_period_lock();

-- The voucher date check now also refuses a date inside an active locked range.
CREATE OR REPLACE FUNCTION ac_check_open_period() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE locked date; lf date; lt date;
BEGIN
  SELECT locked_through INTO locked FROM ac_settings WHERE id FOR SHARE;
  IF locked IS NOT NULL AND NEW.voucher_date <= locked THEN
    RAISE EXCEPTION 'The books are locked through %: a voucher cannot be dated %', locked, NEW.voucher_date
      USING ERRCODE = '23514';
  END IF;
  SELECT from_date, to_date INTO lf, lt FROM ac_period_locks
    WHERE unlocked_at IS NULL AND NEW.voucher_date BETWEEN from_date AND to_date LIMIT 1;
  IF lf IS NOT NULL THEN
    RAISE EXCEPTION 'The period % to % is locked: a voucher cannot be dated %', lf, lt, NEW.voucher_date
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
