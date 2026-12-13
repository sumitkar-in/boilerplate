-- Full audit trail: rows are append-only and chained. Each tenant's rows (and the platform's, with no tenant)
-- form a chain: a row's hash covers the previous row's hash and the row itself, so an edited, removed or
-- reordered row breaks every hash after it, and `verify` finds where.
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS seq bigint GENERATED ALWAYS AS IDENTITY;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entity varchar(64);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS entity_id varchar(128);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS outcome varchar(16) NOT NULL DEFAULT 'success';
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS prev_hash char(64);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS hash char(64);

CREATE UNIQUE INDEX IF NOT EXISTS audit_logs_seq_idx ON audit_logs (seq);
CREATE INDEX IF NOT EXISTS audit_logs_tenant_seq_idx ON audit_logs (tenant_id, seq);
CREATE INDEX IF NOT EXISTS audit_logs_entity_idx ON audit_logs (tenant_id, entity, entity_id);

-- The one place the hash is defined; the trigger and the verifier both call it.
CREATE OR REPLACE FUNCTION audit_row_hash(prev text, r audit_logs) RETURNS char(64)
LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to(
    coalesce(prev, '') || '|' || coalesce(r.tenant_id::text, '') || '|' || coalesce(r.user_id::text, '')
    || '|' || r.action || '|' || coalesce(r.entity, '') || '|' || coalesce(r.entity_id, '')
    || '|' || r.outcome || '|' || coalesce(r.metadata::text, '')
    || '|' || extract(epoch FROM r.created_at)::text, 'UTF8')), 'hex')
$$;

CREATE OR REPLACE FUNCTION audit_chain() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prev text;
BEGIN
  -- One writer at a time per chain, so two rows never take the same predecessor.
  PERFORM pg_advisory_xact_lock(hashtext('audit:' || coalesce(NEW.tenant_id::text, 'platform')));
  SELECT hash INTO prev FROM audit_logs
    WHERE tenant_id IS NOT DISTINCT FROM NEW.tenant_id AND hash IS NOT NULL
    ORDER BY seq DESC LIMIT 1;
  NEW.prev_hash := coalesce(prev, repeat('0', 64));
  NEW.hash := audit_row_hash(NEW.prev_hash, NEW);
  RETURN NEW;
END $$;

-- Backfill the rows written before the chain, oldest first, one chain per tenant.
DO $$
DECLARE r audit_logs; prev text; last_tenant uuid; first boolean := true;
BEGIN
  PERFORM set_config('app.audit_purge', 'on', true);
  FOR r IN SELECT * FROM audit_logs WHERE hash IS NULL ORDER BY tenant_id NULLS FIRST, created_at, seq LOOP
    IF first OR r.tenant_id IS DISTINCT FROM last_tenant THEN
      prev := repeat('0', 64); last_tenant := r.tenant_id; first := false;
    END IF;
    r.prev_hash := prev;
    r.hash := audit_row_hash(prev, r);
    UPDATE audit_logs SET prev_hash = r.prev_hash, hash = r.hash WHERE id = r.id;
    prev := r.hash;
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS audit_logs_chain ON audit_logs;
CREATE TRIGGER audit_logs_chain BEFORE INSERT ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_chain();

-- Append-only. Removing a tenant for good sets app.audit_purge for its own session; nothing else does.
CREATE OR REPLACE FUNCTION audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('app.audit_purge', true) = 'on' THEN
    RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  RAISE EXCEPTION 'audit_logs is append-only (% refused)', TG_OP;
END $$;

DROP TRIGGER IF EXISTS audit_logs_immutable ON audit_logs;
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_immutable();
DROP TRIGGER IF EXISTS audit_logs_no_truncate ON audit_logs;
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION audit_immutable();
