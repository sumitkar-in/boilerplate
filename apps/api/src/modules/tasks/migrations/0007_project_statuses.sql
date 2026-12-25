CREATE TABLE IF NOT EXISTS task_statuses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  key varchar(32) NOT NULL,
  name varchar(60) NOT NULL,
  category varchar(16) NOT NULL CHECK (category IN ('todo', 'in_progress', 'done')),
  position integer NOT NULL DEFAULT 0,
  wip_limit integer CHECK (wip_limit > 0),
  -- The statuses a task may go to from here; null allows any.
  allowed_to jsonb,
  -- What a task must have before it can enter.
  requirements jsonb NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE (project_id, key)
);

INSERT INTO task_statuses (project_id, key, name, category, position)
SELECT p.id, s.key, s.name, s.category, s.position
FROM task_projects p
CROSS JOIN (VALUES
  ('backlog', 'Backlog', 'todo', 0),
  ('todo', 'To do', 'todo', 1),
  ('in_progress', 'In progress', 'in_progress', 2),
  ('review', 'Review', 'in_progress', 3),
  ('done', 'Done', 'done', 4)
) AS s(key, name, category, position)
ON CONFLICT (project_id, key) DO NOTHING;

CREATE TABLE IF NOT EXISTS task_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  from_status varchar(32),
  to_status varchar(32) NOT NULL,
  to_category varchar(16) NOT NULL,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS task_status_history_project_idx ON task_status_history (project_id, changed_at);
CREATE INDEX IF NOT EXISTS task_status_history_task_idx ON task_status_history (task_id, changed_at);

-- Where each task stands today; when it got there before this is not known.
INSERT INTO task_status_history (task_id, project_id, to_status, to_category, changed_at)
SELECT t.id, t.project_id, t.status,
  CASE WHEN t.completed_at IS NULL THEN 'todo' ELSE 'done' END,
  coalesce(t.completed_at, t.created_at)
FROM tasks t
WHERE NOT EXISTS (SELECT 1 FROM task_status_history h WHERE h.task_id = t.id);
