ALTER TABLE task_projects
  ADD COLUMN IF NOT EXISTS visibility varchar(8) NOT NULL DEFAULT 'open'
    CHECK (visibility IN ('open', 'private'));

CREATE TABLE IF NOT EXISTS task_project_members (
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role varchar(8) NOT NULL CHECK (role IN ('viewer', 'member', 'manager')),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS task_project_members_user_idx ON task_project_members (user_id);
