-- Notice asked of a leaver, and who has to clear them before they go.
ALTER TABLE hr_settings ADD COLUMN IF NOT EXISTS notice_days integer NOT NULL DEFAULT 30;
ALTER TABLE hr_settings ADD COLUMN IF NOT EXISTS exit_clearance_areas jsonb NOT NULL
  DEFAULT '["Manager", "IT", "Finance", "HR", "Access revocation"]';

CREATE TABLE IF NOT EXISTS hr_exits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL,
  reason varchar(500) NOT NULL,
  submitted_on date NOT NULL,
  last_working_day date NOT NULL,
  notice_days integer NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'pending',
  interview text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One open exit a person at a time.
CREATE UNIQUE INDEX IF NOT EXISTS hr_exits_open_key ON hr_exits (employee_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS hr_exit_clearances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exit_id uuid NOT NULL REFERENCES hr_exits(id) ON DELETE CASCADE,
  area varchar(64) NOT NULL,
  note varchar(500),
  cleared_by uuid,
  cleared_at timestamptz,
  UNIQUE (exit_id, area)
);
