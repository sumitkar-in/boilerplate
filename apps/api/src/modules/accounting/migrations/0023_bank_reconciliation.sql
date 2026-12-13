-- Bank statements and matching (ADR 0096). Statements and their lines are never edited; matches are
-- append-only and an undo adds a reversal row.
CREATE TABLE IF NOT EXISTS ac_bank_statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_account_id uuid NOT NULL REFERENCES ac_bank_accounts(id) ON DELETE RESTRICT,
  from_date date NOT NULL,
  to_date date NOT NULL CHECK (to_date >= from_date),
  opening_minor bigint NOT NULL,
  closing_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_bank_statements_account_idx ON ac_bank_statements (bank_account_id, from_date);

CREATE TABLE IF NOT EXISTS ac_bank_statement_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_id uuid NOT NULL REFERENCES ac_bank_statements(id) ON DELETE CASCADE,
  bank_account_id uuid NOT NULL REFERENCES ac_bank_accounts(id) ON DELETE RESTRICT,
  line_no integer NOT NULL,
  line_date date NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  reference varchar(100) NOT NULL DEFAULT '',
  -- Positive is money in, which is a debit on our bank ledger.
  amount_minor bigint NOT NULL CHECK (amount_minor <> 0),
  currency char(3) NOT NULL,
  UNIQUE (statement_id, line_no)
);
CREATE INDEX IF NOT EXISTS ac_bank_statement_lines_account_idx ON ac_bank_statement_lines (bank_account_id, line_date);

CREATE TABLE IF NOT EXISTS ac_bank_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  statement_line_id uuid NOT NULL REFERENCES ac_bank_statement_lines(id) ON DELETE RESTRICT,
  voucher_id uuid NOT NULL,
  line_no smallint NOT NULL,
  batch_key varchar(160) NOT NULL,
  request_hash char(64) NOT NULL,
  reversal_of_id uuid UNIQUE REFERENCES ac_bank_matches(id),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (voucher_id, line_no) REFERENCES ac_voucher_lines (voucher_id, line_no)
);
CREATE INDEX IF NOT EXISTS ac_bank_matches_line_idx ON ac_bank_matches (statement_line_id);
CREATE INDEX IF NOT EXISTS ac_bank_matches_voucher_idx ON ac_bank_matches (voucher_id, line_no);
CREATE INDEX IF NOT EXISTS ac_bank_matches_batch_idx ON ac_bank_matches (batch_key);

DROP TRIGGER IF EXISTS ac_bank_matches_append_only ON ac_bank_matches;
CREATE TRIGGER ac_bank_matches_append_only BEFORE UPDATE OR DELETE ON ac_bank_matches
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_bank_matches_no_truncate ON ac_bank_matches;
CREATE TRIGGER ac_bank_matches_no_truncate BEFORE TRUNCATE ON ac_bank_matches
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_bank_statement_lines_no_update ON ac_bank_statement_lines;
CREATE TRIGGER ac_bank_statement_lines_no_update BEFORE UPDATE ON ac_bank_statement_lines
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_bank_statements_no_update ON ac_bank_statements;
CREATE TRIGGER ac_bank_statements_no_update BEFORE UPDATE ON ac_bank_statements
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();

-- A voucher line is live in at most one match, and only for the bank account that owns its ledger.
CREATE OR REPLACE FUNCTION ac_check_bank_match() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.reversal_of_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(current_schema() || ':ac-match:' || NEW.voucher_id || ':' || NEW.line_no));
  IF NOT EXISTS (
    SELECT 1 FROM ac_voucher_lines l
    JOIN ac_bank_accounts a ON a.ledger_id = l.ledger_id
    JOIN ac_bank_statement_lines s ON s.bank_account_id = a.id
    WHERE l.voucher_id = NEW.voucher_id AND l.line_no = NEW.line_no AND s.id = NEW.statement_line_id
  ) THEN
    RAISE EXCEPTION 'The voucher line is not on this bank account' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM ac_bank_matches m
    WHERE m.voucher_id = NEW.voucher_id AND m.line_no = NEW.line_no AND m.reversal_of_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM ac_bank_matches r WHERE r.reversal_of_id = m.id)
  ) THEN
    RAISE EXCEPTION 'The voucher line is already matched' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ac_bank_matches_check ON ac_bank_matches;
CREATE TRIGGER ac_bank_matches_check BEFORE INSERT ON ac_bank_matches
  FOR EACH ROW EXECUTE FUNCTION ac_check_bank_match();

-- At commit, a statement line's live matches add up to it, or there are none.
CREATE OR REPLACE FUNCTION ac_check_bank_match_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  matched numeric;
  wanted bigint;
BEGIN
  SELECT sum(l.debit_minor - l.credit_minor) INTO matched
    FROM ac_bank_matches m
    JOIN ac_voucher_lines l ON l.voucher_id = m.voucher_id AND l.line_no = m.line_no
    WHERE m.statement_line_id = NEW.statement_line_id AND m.reversal_of_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM ac_bank_matches r WHERE r.reversal_of_id = m.id);
  SELECT amount_minor INTO wanted FROM ac_bank_statement_lines WHERE id = NEW.statement_line_id;
  IF matched IS NOT NULL AND matched <> wanted THEN
    RAISE EXCEPTION 'The matched entries do not add up to the statement line' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ac_bank_matches_total ON ac_bank_matches;
CREATE CONSTRAINT TRIGGER ac_bank_matches_total AFTER INSERT ON ac_bank_matches
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ac_check_bank_match_total();
