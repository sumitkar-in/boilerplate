CREATE TABLE IF NOT EXISTS task_groupings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  kind varchar(12) NOT NULL CHECK (kind IN ('section', 'component', 'category', 'milestone', 'release')),
  name varchar(80) NOT NULL,
  due_date date,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS task_groupings_name_idx ON task_groupings (project_id, kind, lower(name));

ALTER TABLE task_projects ADD COLUMN IF NOT EXISTS folder varchar(80) NOT NULL DEFAULT '';

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS section_id uuid REFERENCES task_groupings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS component_id uuid REFERENCES task_groupings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES task_groupings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS milestone_id uuid REFERENCES task_groupings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS release_id uuid REFERENCES task_groupings(id) ON DELETE SET NULL;
