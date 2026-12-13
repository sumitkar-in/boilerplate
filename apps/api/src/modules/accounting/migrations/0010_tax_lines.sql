-- T-178 PR 2: tax lines. One row per item and component, written with the voucher in the same transaction.
-- Append-only like the voucher lines they belong to; a correction is a reversal voucher.
CREATE TABLE IF NOT EXISTS ac_tax_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL REFERENCES ac_vouchers(id) ON DELETE RESTRICT,
  item_no integer NOT NULL CHECK (item_no >= 1),
  tax_code_id uuid NOT NULL REFERENCES ac_tax_codes(id) ON DELETE RESTRICT,
  rate_id uuid NOT NULL REFERENCES ac_tax_rates(id) ON DELETE RESTRICT,
  component varchar(24) NOT NULL,
  label varchar(64) NOT NULL,
  rate_bp integer NOT NULL CHECK (rate_bp >= 0 AND rate_bp <= 100000),
  supply varchar(8) NOT NULL CHECK (supply IN ('within', 'between')),
  direction varchar(8) NOT NULL CHECK (direction IN ('output', 'input')),
  -- Output tax is owed, so it is never recoverable; input tax is claimable ('full') until a later task adds
  -- partial and blocked credit.
  recoverable varchar(8) NOT NULL CHECK (recoverable IN ('full', 'partial', 'none', 'blocked')),
  base_minor bigint NOT NULL CHECK (base_minor > 0 AND base_minor <= 9000000000000000000),
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0 AND amount_minor <= 9000000000000000000),
  currency char(3) NOT NULL,
  -- The ledger the component's tax was posted to, so the sum can be checked against the voucher lines.
  ledger_id uuid NOT NULL REFERENCES ac_ledgers(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (voucher_id, item_no, component)
);
CREATE INDEX IF NOT EXISTS ac_tax_lines_voucher_idx ON ac_tax_lines (voucher_id);
CREATE INDEX IF NOT EXISTS ac_tax_lines_report_idx ON ac_tax_lines (tax_code_id, component, created_at);

CREATE OR REPLACE FUNCTION ac_block_tax_line_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Tax lines are immutable: % on % is not allowed, post a reversal instead', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_tax_lines_immutable ON ac_tax_lines;
CREATE TRIGGER ac_tax_lines_immutable BEFORE UPDATE OR DELETE ON ac_tax_lines
  FOR EACH ROW EXECUTE FUNCTION ac_block_tax_line_mutation();
DROP TRIGGER IF EXISTS ac_tax_lines_no_truncate ON ac_tax_lines;
CREATE TRIGGER ac_tax_lines_no_truncate BEFORE TRUNCATE ON ac_tax_lines
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_tax_line_mutation();

-- A tax line's currency is its voucher's.
CREATE OR REPLACE FUNCTION ac_check_tax_line_currency() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF NEW.currency IS DISTINCT FROM (SELECT currency FROM ac_vouchers WHERE id = NEW.voucher_id) THEN
    RAISE EXCEPTION 'Tax line currency must match its voucher' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_tax_lines_currency ON ac_tax_lines;
CREATE TRIGGER ac_tax_lines_currency BEFORE INSERT ON ac_tax_lines
  FOR EACH ROW EXECUTE FUNCTION ac_check_tax_line_currency();

-- At commit, for every ledger a voucher has tax lines on, the tax lines add up to the voucher lines on that
-- ledger: what the tax calculation says and what the books hold cannot differ.
CREATE OR REPLACE FUNCTION ac_check_tax_line_sum() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE bad uuid;
BEGIN
  SELECT t.ledger_id INTO bad
  FROM (
    SELECT ledger_id, SUM(amount_minor) AS s FROM ac_tax_lines WHERE voucher_id = NEW.voucher_id GROUP BY ledger_id
  ) t
  WHERE t.s <> COALESCE((
    SELECT SUM(debit_minor + credit_minor) FROM ac_voucher_lines l
    WHERE l.voucher_id = NEW.voucher_id AND l.ledger_id = t.ledger_id), 0)
  LIMIT 1;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Tax lines do not add up to the voucher lines on ledger %', bad USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS ac_tax_lines_sum ON ac_tax_lines;
CREATE CONSTRAINT TRIGGER ac_tax_lines_sum AFTER INSERT ON ac_tax_lines
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ac_check_tax_line_sum();

-- The company jurisdiction and scheme decide within or between; they cannot change once tax is posted.
CREATE OR REPLACE FUNCTION ac_lock_tax_settings() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF (NEW.jurisdiction_code IS DISTINCT FROM OLD.jurisdiction_code OR NEW.scheme IS DISTINCT FROM OLD.scheme)
     AND EXISTS (SELECT 1 FROM ac_tax_lines) THEN
    RAISE EXCEPTION 'The tax jurisdiction and scheme cannot change after tax has been posted' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_tax_settings_lock ON ac_tax_settings;
CREATE TRIGGER ac_tax_settings_lock BEFORE UPDATE ON ac_tax_settings
  FOR EACH ROW EXECUTE FUNCTION ac_lock_tax_settings();
