-- How quickly a project means to answer and finish what it is asked.
CREATE TABLE IF NOT EXISTS task_sla_policies (
  project_id uuid PRIMARY KEY REFERENCES task_projects(id) ON DELETE CASCADE,
  decision_hours integer,
  finish_hours integer
);
-- Taken when the request arrives, so a later change of target does not move promises already made.
ALTER TABLE task_requests ADD COLUMN IF NOT EXISTS decision_due_at timestamptz;
ALTER TABLE task_requests ADD COLUMN IF NOT EXISTS finish_due_at timestamptz;
CREATE TABLE IF NOT EXISTS task_sla_breaches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES task_requests(id) ON DELETE CASCADE,
  kind varchar(8) NOT NULL CHECK (kind IN ('decision', 'finish')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, kind)
);
