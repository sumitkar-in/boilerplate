-- The date on the supplier's own invoice, when it differs from the day the bill was booked (bill_date, which stays the
-- voucher date). Credit days, GST matching and time limits run from it. Null means the two are the same: bills are
-- immutable, so earlier rows cannot be filled.
ALTER TABLE ac_bills ADD COLUMN document_date date;
ALTER TABLE ac_bills DROP CONSTRAINT IF EXISTS ac_bills_check;
ALTER TABLE ac_bills ADD CONSTRAINT ac_bills_dates_check
  CHECK (coalesce(document_date, bill_date) <= bill_date AND due_date >= coalesce(document_date, bill_date));

-- A supplier's numbers restart with the supplier's year, so the year is the one the invoice is dated in.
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
      AND (NEW.direction = 'receivable'
        OR ac_fiscal_year(coalesce(b.document_date, b.bill_date))
          = ac_fiscal_year(coalesce(NEW.document_date, NEW.bill_date)))
      AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = b.voucher_id)
  ) THEN
    RAISE EXCEPTION 'This party already has a bill with this number'
      USING ERRCODE = '23505', TABLE = 'party_bills',
        DETAIL = format('Key (number)=(%s) already exists.', NEW.bill_no);
  END IF;
  RETURN NEW;
END;
$$;
