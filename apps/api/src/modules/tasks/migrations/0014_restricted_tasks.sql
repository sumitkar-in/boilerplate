ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS restricted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_by uuid;

UPDATE tasks t SET created_by = a.actor_user_id
  FROM task_activity a
 WHERE a.task_id = t.id AND a.action = 'created' AND t.created_by IS NULL;

CREATE TABLE IF NOT EXISTS task_viewers (
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  PRIMARY KEY (task_id, user_id)
);
