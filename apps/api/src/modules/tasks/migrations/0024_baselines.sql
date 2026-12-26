-- A project's dates as they were at one moment, to compare the plan against.
CREATE TABLE IF NOT EXISTS task_baselines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  name varchar(80) NOT NULL,
  entries jsonb NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_baselines_project ON task_baselines (project_id, created_at DESC);
