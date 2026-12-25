-- A status may need someone's approval before a task enters it.
ALTER TABLE task_statuses ADD COLUMN IF NOT EXISTS requires_approval boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS task_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  from_status varchar(32) NOT NULL,
  to_status varchar(32) NOT NULL,
  requested_by uuid NOT NULL,
  approval_request_id uuid,
  state varchar(12) NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'applied', 'rejected', 'withdrawn', 'stale')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
-- One wait at a time per task.
CREATE UNIQUE INDEX IF NOT EXISTS idx_task_approvals_pending ON task_approvals (task_id) WHERE state = 'pending';
