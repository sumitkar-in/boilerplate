ALTER TABLE visitors ALTER COLUMN entry_time DROP NOT NULL;
ALTER TABLE visitors ALTER COLUMN email DROP NOT NULL;
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS status varchar(16) NOT NULL DEFAULT 'expected'
  CHECK (status IN ('expected', 'checked_in', 'checked_out', 'cancelled'));
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS company varchar(255);
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS purpose varchar(255);
-- Soft reference to employees (no FK: that module may be off for this tenant).
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS host_employee_id uuid;
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS host_name varchar(255);
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS expected_at timestamptz;
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS badge_number varchar(32);
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS vehicle_number varchar(32);
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS notes varchar(1000);

-- Visits recorded before statuses existed all have an entry time.
UPDATE visitors
  SET status = CASE WHEN exit_time IS NULL THEN 'checked_in' ELSE 'checked_out' END
  WHERE status = 'expected' AND entry_time IS NOT NULL;

CREATE INDEX IF NOT EXISTS visitors_status_idx ON visitors (status);
CREATE INDEX IF NOT EXISTS visitors_created_at_idx ON visitors (created_at DESC);
CREATE INDEX IF NOT EXISTS visitors_expected_at_idx ON visitors (expected_at);
CREATE UNIQUE INDEX IF NOT EXISTS visitors_badge_number_uq ON visitors (badge_number) WHERE badge_number IS NOT NULL;
