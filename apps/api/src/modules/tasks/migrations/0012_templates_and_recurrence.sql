CREATE TABLE IF NOT EXISTS task_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(8) NOT NULL CHECK (kind IN ('task', 'project')),
  name varchar(120) NOT NULL,
  content jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS task_templates_name_idx ON task_templates (kind, lower(name));

CREATE TABLE IF NOT EXISTS task_recurrences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  content jsonb NOT NULL,
  frequency varchar(8) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  every integer NOT NULL CHECK (every > 0),
  start_on date NOT NULL,
  -- Occurrences are counted from the start, so a month-end date does not drift.
  runs integer NOT NULL DEFAULT 0,
  next_on date NOT NULL,
  due_in_days integer,
  active boolean NOT NULL DEFAULT true,
  -- The task is created with this person's access; it stops when they lose it.
  created_by uuid NOT NULL,
  last_error varchar(255),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_recurrences_due_idx ON task_recurrences (next_on) WHERE active;
