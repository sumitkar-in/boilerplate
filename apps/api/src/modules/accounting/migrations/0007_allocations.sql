-- T-177 PR 3: allocations. A settlement (a receipt: credit to a customer's receivable ledger; a payment: debit to a
-- vendor's payable ledger) is matched against bills. Each allocation points at the exact settlement LINE, so one
-- receipt line can never be used twice. Append-only: undoing an allocation inserts a reversal row. Outstanding on a
-- bill is amount minus net allocations; unapplied cash on a line is amount minus net allocations. Nothing is stored.
CREATE TABLE IF NOT EXISTS ac_bill_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES ac_bills (id) ON DELETE RESTRICT,
  settlement_voucher_id uuid NOT NULL,
  settlement_line_no smallint NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 9000000000000000000),
  currency char(3) NOT NULL,
  -- derived, never from the client: the later of the bill date and the settlement date (a reversal row: today)
  allocated_on date NOT NULL,
  -- the idempotency key of the request; one request may insert several rows (auto-allocate), one per bill
  batch_key varchar(160) NOT NULL,
  request_hash char(64) NOT NULL,
  reversal_of_id uuid UNIQUE REFERENCES ac_bill_allocations (id) ON DELETE RESTRICT,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (settlement_voucher_id, settlement_line_no) REFERENCES ac_voucher_lines (voucher_id, line_no) ON DELETE RESTRICT,
  UNIQUE (batch_key, bill_id)
);
CREATE INDEX IF NOT EXISTS ac_bill_allocations_bill_idx ON ac_bill_allocations (bill_id);
CREATE INDEX IF NOT EXISTS ac_bill_allocations_line_idx ON ac_bill_allocations (settlement_voucher_id, settlement_line_no);
CREATE INDEX IF NOT EXISTS ac_bill_allocations_date_idx ON ac_bill_allocations (allocated_on);

-- Net allocated against a bill: allocations minus their reversals.
CREATE OR REPLACE FUNCTION ac_net_allocated_to_bill(p_bill uuid) RETURNS numeric
LANGUAGE sql STABLE SET search_path FROM CURRENT AS $$
  SELECT COALESCE(SUM(CASE WHEN reversal_of_id IS NULL THEN amount_minor ELSE -amount_minor END), 0)
  FROM ac_bill_allocations WHERE bill_id = p_bill
$$;
CREATE OR REPLACE FUNCTION ac_net_allocated_from_line(p_voucher uuid, p_line smallint) RETURNS numeric
LANGUAGE sql STABLE SET search_path FROM CURRENT AS $$
  SELECT COALESCE(SUM(CASE WHEN reversal_of_id IS NULL THEN amount_minor ELSE -amount_minor END), 0)
  FROM ac_bill_allocations WHERE settlement_voucher_id = p_voucher AND settlement_line_no = p_line
$$;

-- Re-checks every allocation, so the rules hold even if the service is bypassed. It locks the bill row and then the
-- settlement line row FOR UPDATE (always in that order) before summing, so two concurrent allocations cannot both
-- pass the caps under READ COMMITTED. Row locks do not fire the immutability triggers.
CREATE OR REPLACE FUNCTION ac_check_allocation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  b record;
  l record;
  p record;
  orig record;
  settle_day date;
  expected_ledger uuid;
  line_amount bigint;
BEGIN
  SELECT * INTO b FROM ac_bills WHERE id = NEW.bill_id FOR UPDATE;
  SELECT ledger_id, debit_minor, credit_minor, currency INTO l
    FROM ac_voucher_lines WHERE voucher_id = NEW.settlement_voucher_id AND line_no = NEW.settlement_line_no FOR UPDATE;
  SELECT receivable_ledger_id, payable_ledger_id INTO p FROM ac_parties WHERE id = b.party_id;
  SELECT voucher_date INTO settle_day FROM ac_vouchers WHERE id = NEW.settlement_voucher_id;

  -- the settlement line is on the same party's ledger, on the opposite side of the bill, in the same currency
  IF b.direction = 'receivable' THEN
    expected_ledger := p.receivable_ledger_id; line_amount := l.credit_minor;
  ELSE
    expected_ledger := p.payable_ledger_id; line_amount := l.debit_minor;
  END IF;
  IF l.ledger_id IS DISTINCT FROM expected_ledger OR line_amount IS NULL OR line_amount <= 0 THEN
    RAISE EXCEPTION 'The settlement line must be on the same party''s % ledger, on the settling side', b.direction
      USING ERRCODE = '23514';
  END IF;
  IF l.currency IS DISTINCT FROM b.currency OR NEW.currency IS DISTINCT FROM b.currency THEN
    RAISE EXCEPTION 'The settlement and the bill must be in the same currency' USING ERRCODE = '23514';
  END IF;

  IF NEW.reversal_of_id IS NULL THEN
    -- a reversed bill or settlement, or a settlement that is itself a reversal, cannot be allocated
    IF EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id IN (b.voucher_id, NEW.settlement_voucher_id))
       OR EXISTS (SELECT 1 FROM ac_vouchers s WHERE s.id = NEW.settlement_voucher_id AND s.reversal_of_id IS NOT NULL) THEN
      RAISE EXCEPTION 'A reversed bill or settlement, or a reversal voucher, cannot be allocated' USING ERRCODE = '23514';
    END IF;
    IF NEW.allocated_on < GREATEST(b.bill_date, settle_day) THEN
      RAISE EXCEPTION 'The allocation cannot be dated before the bill or the settlement' USING ERRCODE = '23514';
    END IF;
    IF ac_net_allocated_to_bill(NEW.bill_id) + NEW.amount_minor > b.amount_minor THEN
      RAISE EXCEPTION 'The allocation exceeds what is outstanding on the bill' USING ERRCODE = '23514';
    END IF;
    IF ac_net_allocated_from_line(NEW.settlement_voucher_id, NEW.settlement_line_no) + NEW.amount_minor > line_amount THEN
      RAISE EXCEPTION 'The allocation exceeds the unapplied amount of the settlement line' USING ERRCODE = '23514';
    END IF;
  ELSE
    -- a reversal mirrors exactly one original allocation (the UNIQUE index stops a second reversal)
    SELECT * INTO orig FROM ac_bill_allocations WHERE id = NEW.reversal_of_id;
    IF orig.id IS NULL OR orig.reversal_of_id IS NOT NULL
       OR orig.bill_id <> NEW.bill_id
       OR orig.settlement_voucher_id <> NEW.settlement_voucher_id
       OR orig.settlement_line_no <> NEW.settlement_line_no
       OR orig.amount_minor <> NEW.amount_minor THEN
      RAISE EXCEPTION 'A reversal must mirror one original allocation' USING ERRCODE = '23514';
    END IF;
    IF NEW.allocated_on < orig.allocated_on THEN
      RAISE EXCEPTION 'A reversal cannot be dated before its allocation' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_bill_allocations_check ON ac_bill_allocations;
CREATE TRIGGER ac_bill_allocations_check BEFORE INSERT ON ac_bill_allocations
  FOR EACH ROW EXECUTE FUNCTION ac_check_allocation();

CREATE OR REPLACE FUNCTION ac_block_allocation_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'Allocations are append-only: % on % is not allowed, reverse the allocation instead', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_bill_allocations_immutable ON ac_bill_allocations;
CREATE TRIGGER ac_bill_allocations_immutable BEFORE UPDATE OR DELETE ON ac_bill_allocations
  FOR EACH ROW EXECUTE FUNCTION ac_block_allocation_mutation();
DROP TRIGGER IF EXISTS ac_bill_allocations_no_truncate ON ac_bill_allocations;
CREATE TRIGGER ac_bill_allocations_no_truncate BEFORE TRUNCATE ON ac_bill_allocations
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_allocation_mutation();

-- A voucher cannot be reversed while an allocation still touches its bills or settlement lines: undo the
-- allocations first. Same lock order as above (bills, then lines), so an allocation and a reversal racing each
-- other cannot both succeed.
CREATE OR REPLACE FUNCTION ac_check_reversal_allocations() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  IF NEW.reversal_of_id IS NULL THEN RETURN NEW; END IF;
  PERFORM 1 FROM ac_bills WHERE voucher_id = NEW.reversal_of_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM ac_voucher_lines WHERE voucher_id = NEW.reversal_of_id ORDER BY line_no FOR UPDATE;
  IF EXISTS (SELECT 1 FROM ac_bills b WHERE b.voucher_id = NEW.reversal_of_id AND ac_net_allocated_to_bill(b.id) > 0)
     OR EXISTS (
       SELECT 1 FROM ac_voucher_lines l WHERE l.voucher_id = NEW.reversal_of_id
         AND ac_net_allocated_from_line(l.voucher_id, l.line_no) > 0) THEN
    RAISE EXCEPTION 'This voucher has live allocations: reverse them before reversing the voucher' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_vouchers_reversal_allocations ON ac_vouchers;
CREATE TRIGGER ac_vouchers_reversal_allocations BEFORE INSERT ON ac_vouchers
  FOR EACH ROW EXECUTE FUNCTION ac_check_reversal_allocations();
