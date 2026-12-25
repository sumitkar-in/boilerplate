ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS start_date timestamptz,
  -- An employee, as assignees are.
  ADD COLUMN IF NOT EXISTS reporter_id uuid;

CREATE TABLE IF NOT EXISTS task_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  remind_at timestamptz NOT NULL,
  sent_at timestamptz,
  UNIQUE (task_id, user_id, remind_at)
);
CREATE INDEX IF NOT EXISTS task_reminders_pending_idx ON task_reminders (remind_at) WHERE sent_at IS NULL;
