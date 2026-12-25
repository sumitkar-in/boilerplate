-- Timers, billable time and weekly timesheets.
ALTER TABLE task_time_logs ADD COLUMN IF NOT EXISTS billable boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS task_timers (
  -- One running timer per person.
  user_id uuid PRIMARY KEY,
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS task_timesheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  week_start date NOT NULL,
  state varchar(10) NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted', 'approved', 'rejected')),
  -- The time as sent, so what was approved outlives the tasks it was logged on.
  entries jsonb NOT NULL,
  approval_request_id uuid,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  UNIQUE (user_id, week_start)
);
CREATE INDEX IF NOT EXISTS idx_task_time_logs_user_day ON task_time_logs (user_id, spent_on);
