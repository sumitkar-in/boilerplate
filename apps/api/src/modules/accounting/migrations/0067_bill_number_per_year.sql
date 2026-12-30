-- A bill number was unique per party for ever, so a bill reversed for a mistake could not be entered again, and a
-- supplier who starts numbering afresh each year was refused. Now: once among bills that still stand, and for a
-- supplier's bills once per financial year of the books. A trigger, because an index cannot see a reversal.
DROP INDEX IF EXISTS ac_bills_party_no_uq;
CREATE INDEX IF NOT EXISTS ac_bills_party_no_idx ON ac_bills (party_id, direction, lower(btrim(bill_no)));

CREATE OR REPLACE FUNCTION ac_fiscal_year(day date) RETURNS integer
LANGUAGE sql STABLE SET search_path FROM CURRENT AS $$
  SELECT extract(year FROM day)::int
    - CASE WHEN extract(month FROM day) < coalesce((SELECT fiscal_year_start_month FROM ac_settings LIMIT 1), 1)
        THEN 1 ELSE 0 END;
$$;

CREATE OR REPLACE FUNCTION ac_check_bill_no() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  -- Two sessions entering the same bill wait for each other here.
  PERFORM pg_advisory_xact_lock(hashtext(
    current_schema() || ':ac-bill-no:' || NEW.party_id || ':' || NEW.direction || ':' || lower(btrim(NEW.bill_no))));
  IF EXISTS (
    SELECT 1 FROM ac_bills b
    WHERE b.party_id = NEW.party_id AND b.direction = NEW.direction
      AND lower(btrim(b.bill_no)) = lower(btrim(NEW.bill_no))
      AND (NEW.direction = 'receivable' OR ac_fiscal_year(b.bill_date) = ac_fiscal_year(NEW.bill_date))
      AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = b.voucher_id)
  ) THEN
    RAISE EXCEPTION 'This party already has a bill with this number'
      USING ERRCODE = '23505', TABLE = 'party_bills',
        DETAIL = format('Key (number)=(%s) already exists.', NEW.bill_no);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS ac_bills_number ON ac_bills;
CREATE TRIGGER ac_bills_number BEFORE INSERT ON ac_bills
  FOR EACH ROW EXECUTE FUNCTION ac_check_bill_no();
