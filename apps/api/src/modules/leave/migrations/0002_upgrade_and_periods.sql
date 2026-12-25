-- 0001 was released in two shapes. A tenant migrated from the first one (leave_* tables, whole half-days) is
-- converted here; on the second shape this block does nothing.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema = current_schema() AND table_name = 'leave_types') THEN
    ALTER TABLE leave_settings RENAME TO hr_leave_settings;
    ALTER TABLE leave_holidays RENAME TO hr_holidays;
    ALTER TABLE leave_types RENAME TO hr_leave_types;
    ALTER TABLE leave_requests RENAME TO hr_leave_requests;
    ALTER TABLE leave_entries RENAME TO hr_leave_entries;
    ALTER INDEX leave_holidays_date_uq RENAME TO hr_holidays_date_uq;
    ALTER INDEX leave_types_name_uq RENAME TO hr_leave_types_name_uq;
    ALTER INDEX idx_leave_requests_employee RENAME TO idx_hr_leave_requests_employee;
    ALTER INDEX idx_leave_requests_status RENAME TO idx_hr_leave_requests_status;
    ALTER INDEX idx_leave_entries_balance RENAME TO idx_hr_leave_entries_balance;
    -- One half-day is 500 thousandths of a day.
    ALTER TABLE hr_leave_requests RENAME COLUMN half_days TO units;
    UPDATE hr_leave_requests SET units = units * 500;
    ALTER TABLE hr_leave_entries RENAME COLUMN half_days TO units;
    UPDATE hr_leave_entries SET units = units * 500;
    ALTER TABLE hr_leave_entries DROP CONSTRAINT leave_entries_kind_check;
    ALTER TABLE hr_leave_entries ADD CONSTRAINT hr_leave_entries_kind_check
      CHECK (kind IN ('allocation','accrual','carry_forward','expiry','encashment','taken','reversal'));
    ALTER TABLE hr_leave_entries ADD COLUMN period_key varchar(16);
  END IF;
END $$;

-- Entries posted by a job have no person behind them.
ALTER TABLE hr_leave_entries ALTER COLUMN created_by DROP NOT NULL;
-- A carry-forward leaves one year and enters the next in the same period, so the year is part of the key.
DROP INDEX IF EXISTS hr_leave_entries_period_uq;
CREATE UNIQUE INDEX hr_leave_entries_period_uq
  ON hr_leave_entries (employee_id, leave_type_id, kind, leave_year, period_key) WHERE period_key IS NOT NULL;
-- Holidays by location: no branch means every branch.
ALTER TABLE hr_holidays ADD COLUMN IF NOT EXISTS branch_id uuid;
DROP INDEX IF EXISTS hr_holidays_date_uq;
CREATE UNIQUE INDEX hr_holidays_date_uq
  ON hr_holidays (holiday_date, COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));
