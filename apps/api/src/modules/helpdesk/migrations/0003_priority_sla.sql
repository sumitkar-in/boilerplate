-- Priority, the time each priority is given, and when a ticket was settled.
ALTER TABLE hr_tickets ADD COLUMN IF NOT EXISTS priority varchar(8) NOT NULL DEFAULT 'normal'
  CHECK (priority IN ('low','normal','high','urgent'));
ALTER TABLE hr_tickets ADD COLUMN IF NOT EXISTS due_at timestamptz;
ALTER TABLE hr_tickets ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
UPDATE hr_tickets SET resolved_at = updated_at WHERE status IN ('resolved','closed') AND resolved_at IS NULL;
CREATE TABLE IF NOT EXISTS hr_sla (
  priority varchar(8) PRIMARY KEY CHECK (priority IN ('low','normal','high','urgent')),
  hours integer NOT NULL CHECK (hours > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
