-- T-177 PR 2: bills. A bill is a receivable (customer invoice) or payable (vendor bill) created by one voucher line:
-- a debit to a party's receivable ledger, or a credit to its payable ledger. Insert-only, like vouchers. There is no
-- balance column: outstanding is derived (bill amount minus allocations, PR 3), and a bill whose voucher was reversed
-- has nothing outstanding.
CREATE TABLE IF NOT EXISTS ac_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES ac_parties (id) ON DELETE RESTRICT,
  direction varchar(10) NOT NULL CHECK (direction IN ('receivable', 'payable')),
  voucher_id uuid NOT NULL,
  line_no smallint NOT NULL,
  bill_no varchar(64) NOT NULL CHECK (length(btrim(bill_no)) > 0),
  bill_date date NOT NULL,
  due_date date NOT NULL,
  currency char(3) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 9000000000000000000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (due_date >= bill_date),
  -- one bill per voucher line, pointing at the exact line that created it
  FOREIGN KEY (voucher_id, line_no) REFERENCES ac_voucher_lines (voucher_id, line_no) ON DELETE RESTRICT,
  UNIQUE (voucher_id, line_no)
);
-- The same vendor bill (or customer invoice) number cannot be booked twice for a party: the classic double payment.
CREATE UNIQUE INDEX IF NOT EXISTS ac_bills_party_no_uq ON ac_bills (party_id, direction, lower(btrim(bill_no)));
CREATE INDEX IF NOT EXISTS ac_bills_party_due_idx ON ac_bills (party_id, direction, due_date);
CREATE INDEX IF NOT EXISTS ac_bills_due_idx ON ac_bills (direction, due_date);

-- The bill must match its line exactly: the party's own ledger for its direction, the right side, the same
-- amount and currency, dated like the voucher. Enforced here so it holds even if the service is bypassed.
CREATE OR REPLACE FUNCTION ac_check_bill() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  line record;
  party record;
  voucher_day date;
  expected_ledger uuid;
  line_amount bigint;
BEGIN
  SELECT ledger_id, debit_minor, credit_minor, currency INTO line
    FROM ac_voucher_lines WHERE voucher_id = NEW.voucher_id AND line_no = NEW.line_no;
  SELECT receivable_ledger_id, payable_ledger_id INTO party FROM ac_parties WHERE id = NEW.party_id;
  SELECT voucher_date INTO voucher_day FROM ac_vouchers WHERE id = NEW.voucher_id;
  IF NEW.direction = 'receivable' THEN
    expected_ledger := party.receivable_ledger_id;
    line_amount := line.debit_minor;
  ELSE
    expected_ledger := party.payable_ledger_id;
    line_amount := line.credit_minor;
  END IF;
  IF expected_ledger IS NULL OR line.ledger_id IS DISTINCT FROM expected_ledger THEN
    RAISE EXCEPTION 'A % bill must sit on the party''s own % ledger', NEW.direction, NEW.direction
      USING ERRCODE = '23514';
  END IF;
  IF line_amount IS DISTINCT FROM NEW.amount_minor OR line.currency IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'The bill amount and currency must equal its voucher line (% line %)', NEW.voucher_id, NEW.line_no
      USING ERRCODE = '23514';
  END IF;
  IF voucher_day IS DISTINCT FROM NEW.bill_date THEN
    RAISE EXCEPTION 'The bill date must equal the voucher date' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_bills_check ON ac_bills;
CREATE TRIGGER ac_bills_check BEFORE INSERT ON ac_bills
  FOR EACH ROW EXECUTE FUNCTION ac_check_bill();

CREATE OR REPLACE FUNCTION ac_block_bill_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Bills are immutable: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_bills_immutable ON ac_bills;
CREATE TRIGGER ac_bills_immutable BEFORE UPDATE OR DELETE ON ac_bills
  FOR EACH ROW EXECUTE FUNCTION ac_block_bill_mutation();
DROP TRIGGER IF EXISTS ac_bills_no_truncate ON ac_bills;
CREATE TRIGGER ac_bills_no_truncate BEFORE TRUNCATE ON ac_bills
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_bill_mutation();
