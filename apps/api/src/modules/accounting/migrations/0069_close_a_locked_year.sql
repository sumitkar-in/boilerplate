-- The last month is normally locked before the year is closed. The closing journal, and its reversal when the year is
-- reopened, move no figure of the locked months, so they are the one thing a lock lets through.
CREATE OR REPLACE FUNCTION ac_check_open_period() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE locked date; lf date; lt date;
BEGIN
  IF NEW.is_closing THEN
    RETURN NEW;
  END IF;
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
