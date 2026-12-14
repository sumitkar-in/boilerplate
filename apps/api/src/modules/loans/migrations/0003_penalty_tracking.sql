-- Overdue penalty is tracked per instalment: what has been charged, what has been paid, and the day it was last
-- charged through. A later payment charges only the days since then, so a penalty is never levied twice.
ALTER TABLE ln_schedule_lines
  ADD COLUMN IF NOT EXISTS penalty_assessed_minor bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_paid_minor bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_through date;
