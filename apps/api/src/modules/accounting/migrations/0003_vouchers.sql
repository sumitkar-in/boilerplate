-- T-172: posting engine tables. Append-only: posted vouchers are never updated or deleted, corrections are
-- reversal vouchers. The rules are enforced in the database as well as in PostingService, so a bug or a
-- direct SQL write cannot break them. Every function pins its search_path to the tenant schema it was
-- created in (SET search_path FROM CURRENT; the runner sets it to the tenant schema for this file).

-- One row. The base currency of the books: set once before the first posting, locked after it.
CREATE TABLE IF NOT EXISTS ac_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  base_currency char(3),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ac_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS ac_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_type_id uuid NOT NULL REFERENCES ac_voucher_types(id) ON DELETE RESTRICT,
  series_id uuid NOT NULL REFERENCES ac_series(id) ON DELETE RESTRICT,
  period_key varchar(16) NOT NULL DEFAULT '',
  number_value bigint NOT NULL CHECK (number_value >= 1),
  number varchar(64) NOT NULL,
  voucher_date date NOT NULL,
  narration varchar(1000) NOT NULL DEFAULT '',
  currency char(3) NOT NULL,
  total_minor bigint NOT NULL CHECK (total_minor > 0 AND total_minor <= 9000000000000000000),
  idempotency_key varchar(128) NOT NULL,
  request_hash char(64) NOT NULL,
  reversal_of_id uuid REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  source_type varchar(64),
  source_id varchar(128),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((source_type IS NULL) = (source_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_vouchers_idem_uq ON ac_vouchers (idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS ac_vouchers_number_uq ON ac_vouchers (series_id, period_key, number_value);
-- A voucher can be reversed once; the reversal cannot be reversed (checked in PostingService).
CREATE UNIQUE INDEX IF NOT EXISTS ac_vouchers_reversal_uq ON ac_vouchers (reversal_of_id) WHERE reversal_of_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ac_vouchers_date_idx ON ac_vouchers (voucher_date, created_at);
CREATE INDEX IF NOT EXISTS ac_vouchers_type_idx ON ac_vouchers (voucher_type_id);
CREATE INDEX IF NOT EXISTS ac_vouchers_source_idx ON ac_vouchers (source_type, source_id) WHERE source_type IS NOT NULL;

CREATE TABLE IF NOT EXISTS ac_voucher_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  line_no smallint NOT NULL CHECK (line_no >= 1),
  ledger_id uuid NOT NULL REFERENCES ac_ledgers(id) ON DELETE RESTRICT,
  debit_minor bigint NOT NULL DEFAULT 0 CHECK (debit_minor >= 0 AND debit_minor <= 9000000000000000000),
  credit_minor bigint NOT NULL DEFAULT 0 CHECK (credit_minor >= 0 AND credit_minor <= 9000000000000000000),
  currency char(3) NOT NULL,
  narration varchar(255) NOT NULL DEFAULT '',
  -- exactly one side carries the amount
  CHECK ((debit_minor > 0) <> (credit_minor > 0)),
  UNIQUE (voucher_id, line_no)
);
CREATE INDEX IF NOT EXISTS ac_voucher_lines_ledger_idx ON ac_voucher_lines (ledger_id, voucher_id);
CREATE INDEX IF NOT EXISTS ac_voucher_lines_voucher_idx ON ac_voucher_lines (voucher_id);

CREATE OR REPLACE FUNCTION ac_block_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Posted vouchers are immutable: % on % is not allowed, post a reversal instead', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;

DROP TRIGGER IF EXISTS ac_vouchers_immutable ON ac_vouchers;
CREATE TRIGGER ac_vouchers_immutable BEFORE UPDATE OR DELETE ON ac_vouchers
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_voucher_lines_immutable ON ac_voucher_lines;
CREATE TRIGGER ac_voucher_lines_immutable BEFORE UPDATE OR DELETE ON ac_voucher_lines
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();
-- Row triggers do not fire on TRUNCATE.
DROP TRIGGER IF EXISTS ac_vouchers_no_truncate ON ac_vouchers;
CREATE TRIGGER ac_vouchers_no_truncate BEFORE TRUNCATE ON ac_vouchers
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_voucher_lines_no_truncate ON ac_voucher_lines;
CREATE TRIGGER ac_voucher_lines_no_truncate BEFORE TRUNCATE ON ac_voucher_lines
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_mutation();

-- At commit: at least 2 lines, debits = credits = header total, every line in the voucher currency.
-- Deferred and attached to BOTH tables, so a header without lines and a stray line both fail.
CREATE OR REPLACE FUNCTION ac_check_voucher_balanced() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  v_id uuid;
  hdr ac_vouchers%ROWTYPE;
  n bigint;
  d numeric;
  c numeric;
BEGIN
  IF TG_TABLE_NAME = 'ac_vouchers' THEN v_id := NEW.id; ELSE v_id := NEW.voucher_id; END IF;
  SELECT * INTO hdr FROM ac_vouchers WHERE id = v_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voucher line without a voucher header' USING ERRCODE = '23514';
  END IF;
  SELECT count(*), COALESCE(sum(debit_minor), 0), COALESCE(sum(credit_minor), 0)
    INTO n, d, c FROM ac_voucher_lines WHERE voucher_id = v_id;
  IF n < 2 OR d <> c OR d <> hdr.total_minor THEN
    RAISE EXCEPTION 'Voucher % is not balanced: % lines, debit %, credit %, header total %', hdr.number, n, d, c, hdr.total_minor
      USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM ac_voucher_lines WHERE voucher_id = v_id AND currency <> hdr.currency) THEN
    RAISE EXCEPTION 'Voucher % mixes currencies', hdr.number USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS ac_vouchers_balanced ON ac_vouchers;
CREATE CONSTRAINT TRIGGER ac_vouchers_balanced AFTER INSERT ON ac_vouchers
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ac_check_voucher_balanced();
DROP TRIGGER IF EXISTS ac_voucher_lines_balanced ON ac_voucher_lines;
CREATE CONSTRAINT TRIGGER ac_voucher_lines_balanced AFTER INSERT ON ac_voucher_lines
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ac_check_voucher_balanced();

-- A voucher must use the books' base currency, and the base currency is locked once a voucher exists.
CREATE OR REPLACE FUNCTION ac_check_voucher_currency() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE base char(3);
BEGIN
  SELECT base_currency INTO base FROM ac_settings WHERE id FOR SHARE;
  IF base IS NULL THEN
    RAISE EXCEPTION 'Set the accounting base currency before posting' USING ERRCODE = '23514';
  END IF;
  IF NEW.currency <> base THEN
    RAISE EXCEPTION 'Voucher currency % differs from the base currency %', NEW.currency, base USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_vouchers_currency ON ac_vouchers;
CREATE TRIGGER ac_vouchers_currency BEFORE INSERT ON ac_vouchers
  FOR EACH ROW EXECUTE FUNCTION ac_check_voucher_currency();

CREATE OR REPLACE FUNCTION ac_lock_base_currency() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF OLD.base_currency IS NOT NULL AND NEW.base_currency IS DISTINCT FROM OLD.base_currency
     AND EXISTS (SELECT 1 FROM ac_vouchers) THEN
    RAISE EXCEPTION 'The base currency cannot change once vouchers are posted' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_settings_lock ON ac_settings;
CREATE TRIGGER ac_settings_lock BEFORE UPDATE ON ac_settings
  FOR EACH ROW EXECUTE FUNCTION ac_lock_base_currency();
