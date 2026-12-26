-- A task shown in further projects. Its own project still owns the key, status, fields and edit rights.
CREATE TABLE IF NOT EXISTS task_project_links (
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, project_id)
);
CREATE INDEX IF NOT EXISTS idx_task_project_links_project ON task_project_links (project_id);
