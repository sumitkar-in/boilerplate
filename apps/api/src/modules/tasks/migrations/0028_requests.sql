-- Work asked for, waiting in a project's queue until someone takes it on or turns it down.
CREATE TABLE IF NOT EXISTS task_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  details text NOT NULL DEFAULT '',
  requester_user_id uuid,
  requester_name varchar(255) NOT NULL,
  status varchar(8) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'declined')),
  note varchar(500),
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_requests_queue ON task_requests (project_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_task_requests_requester ON task_requests (requester_user_id, created_at);
