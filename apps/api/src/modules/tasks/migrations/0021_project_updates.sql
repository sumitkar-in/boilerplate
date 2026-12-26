-- How a project is going, as its managers report it. A later update is a new row; none is edited.
CREATE TABLE IF NOT EXISTS task_project_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  health varchar(10) NOT NULL CHECK (health IN ('on_track', 'at_risk', 'off_track')),
  body text NOT NULL,
  author_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_project_updates_recent ON task_project_updates (project_id, created_at DESC);
