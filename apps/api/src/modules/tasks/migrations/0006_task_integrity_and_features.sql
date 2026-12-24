ALTER TABLE task_projects
  ADD COLUMN IF NOT EXISTS last_sequence integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- Keys survive moves between projects, so look at every task carrying the project's code.
UPDATE task_projects p
SET last_sequence = GREATEST(p.last_sequence, COALESCE((
  SELECT max(substring(t.task_key FROM '-([0-9]+)$')::integer)
  FROM tasks t
  WHERE t.task_key LIKE p.code || '-%'
), 0));

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS story_points integer,
  ADD COLUMN IF NOT EXISTS estimate_minutes integer,
  ADD COLUMN IF NOT EXISTS position double precision NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reminded_at timestamptz;

UPDATE tasks SET position = extract(epoch FROM created_at) WHERE position = 0;
UPDATE tasks SET completed_at = updated_at WHERE status = 'done' AND completed_at IS NULL;

-- A primary assignee must also be listed as an assignee.
UPDATE tasks
SET assignee_ids = jsonb_build_array(primary_assignee_id::text) || assignee_ids
WHERE primary_assignee_id IS NOT NULL
  AND NOT assignee_ids ? primary_assignee_id::text;

CREATE INDEX IF NOT EXISTS tasks_parent_id_idx ON tasks (parent_id);
CREATE INDEX IF NOT EXISTS tasks_board_idx ON tasks (project_id, status, position);
CREATE INDEX IF NOT EXISTS tasks_due_date_idx ON tasks (due_date) WHERE completed_at IS NULL;

ALTER TABLE task_comments
  ADD COLUMN IF NOT EXISTS mention_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS task_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  target_task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  type varchar(16) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_task_id, target_task_id, type)
);
CREATE INDEX IF NOT EXISTS task_links_target_idx ON task_links (target_task_id);

CREATE TABLE IF NOT EXISTS task_time_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  minutes integer NOT NULL CHECK (minutes > 0),
  note text NOT NULL DEFAULT '',
  spent_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_time_logs_task_idx ON task_time_logs (task_id, spent_on);

CREATE TABLE IF NOT EXISTS task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  file_name varchar(255) NOT NULL,
  content_type varchar(127) NOT NULL,
  size_bytes integer NOT NULL,
  storage_key text NOT NULL,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_attachments_task_idx ON task_attachments (task_id, created_at);

CREATE TABLE IF NOT EXISTS task_project_stars (
  user_id uuid NOT NULL,
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, project_id)
);
