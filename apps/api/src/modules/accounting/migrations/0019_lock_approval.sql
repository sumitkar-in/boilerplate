-- Maker-checker for period lock changes (ADR 0093). Off by default. When on, a lock change is a request that a
-- second person approves. Decided requests are history: they never change and nothing is deleted.

ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS lock_approval_required boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS ac_lock_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(32) NOT NULL CHECK (kind IN ('set_through', 'lock_range', 'unlock_range', 'disable_approval')),
  locked_through date,
  previous_locked_through date,
  from_date date,
  to_date date,
  range_id uuid REFERENCES ac_period_locks (id),
  reason varchar(500) NOT NULL DEFAULT '',
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz,
  decision_note varchar(500),
  CONSTRAINT ac_lock_requests_range CHECK (kind <> 'lock_range' OR (from_date IS NOT NULL AND to_date IS NOT NULL)),
  CONSTRAINT ac_lock_requests_unlock CHECK (kind <> 'unlock_range' OR range_id IS NOT NULL),
  CONSTRAINT ac_lock_requests_decided CHECK (
    (status = 'pending') = (decided_at IS NULL) AND (status = 'pending') = (decided_by IS NULL)
  ),
  CONSTRAINT ac_lock_requests_second_person CHECK (status <> 'approved' OR decided_by <> requested_by)
);
CREATE INDEX IF NOT EXISTS ac_lock_requests_status_idx ON ac_lock_change_requests (status, requested_at DESC);
-- One open request at a time for the things there is only one of.
CREATE UNIQUE INDEX IF NOT EXISTS ac_lock_requests_one_pending
  ON ac_lock_change_requests (kind) WHERE status = 'pending' AND kind IN ('set_through', 'disable_approval');
CREATE UNIQUE INDEX IF NOT EXISTS ac_lock_requests_one_unlock
  ON ac_lock_change_requests (range_id) WHERE status = 'pending' AND kind = 'unlock_range';

CREATE OR REPLACE FUNCTION ac_guard_lock_request() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'pending' AND NEW.status <> 'pending'
       AND NEW.id = OLD.id AND NEW.kind = OLD.kind
       AND NEW.locked_through IS NOT DISTINCT FROM OLD.locked_through
       AND NEW.previous_locked_through IS NOT DISTINCT FROM OLD.previous_locked_through
       AND NEW.from_date IS NOT DISTINCT FROM OLD.from_date
       AND NEW.to_date IS NOT DISTINCT FROM OLD.to_date
       AND NEW.range_id IS NOT DISTINCT FROM OLD.range_id
       AND NEW.reason = OLD.reason AND NEW.requested_by = OLD.requested_by
       AND NEW.requested_at = OLD.requested_at THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'Lock change requests can only be decided once: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_lock_requests_guard ON ac_lock_change_requests;
CREATE TRIGGER ac_lock_requests_guard BEFORE UPDATE OR DELETE ON ac_lock_change_requests
  FOR EACH ROW EXECUTE FUNCTION ac_guard_lock_request();
DROP TRIGGER IF EXISTS ac_lock_requests_no_truncate ON ac_lock_change_requests;
CREATE TRIGGER ac_lock_requests_no_truncate BEFORE TRUNCATE ON ac_lock_change_requests
  FOR EACH STATEMENT EXECUTE FUNCTION ac_guard_lock_request();
