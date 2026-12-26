-- Exports a person asked to have made regularly, and the files made.
CREATE TABLE IF NOT EXISTS task_export_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid REFERENCES task_projects(id) ON DELETE CASCADE,
  format varchar(4) NOT NULL CHECK (format IN ('csv', 'json')),
  frequency varchar(8) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  start_on date NOT NULL,
  next_on date NOT NULL,
  run_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_export_schedules_user ON task_export_schedules (user_id);
CREATE INDEX IF NOT EXISTS idx_task_export_schedules_next ON task_export_schedules (next_on);
CREATE TABLE IF NOT EXISTS task_export_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES task_export_schedules(id) ON DELETE CASCADE,
  storage_key text,
  file_name varchar(120),
  row_count integer NOT NULL DEFAULT 0,
  error varchar(300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_export_runs_schedule ON task_export_runs (schedule_id, created_at);
