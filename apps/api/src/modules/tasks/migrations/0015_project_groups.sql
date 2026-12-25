CREATE TABLE IF NOT EXISTS task_project_groups (
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
  role varchar(8) NOT NULL CHECK (role IN ('viewer', 'member', 'manager')),
  PRIMARY KEY (project_id, group_id)
);
