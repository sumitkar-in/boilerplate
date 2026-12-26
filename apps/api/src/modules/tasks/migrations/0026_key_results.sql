-- The measures a goal is judged by.
CREATE TABLE IF NOT EXISTS task_key_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  title varchar(200) NOT NULL,
  start_value numeric(20, 4) NOT NULL,
  target_value numeric(20, 4) NOT NULL,
  current_value numeric(20, 4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_key_results_task ON task_key_results (task_id);
