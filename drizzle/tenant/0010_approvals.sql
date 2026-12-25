-- Shared approvals (ADR 0116). A chain is never edited: a change adds a new version.
CREATE TABLE IF NOT EXISTS approval_chains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject varchar(64) NOT NULL,
  name varchar(128) NOT NULL,
  version integer NOT NULL,
  priority integer NOT NULL DEFAULT 0,
  conditions jsonb NOT NULL DEFAULT '[]',
  steps jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS approval_chains_version_uq ON approval_chains (subject, lower(name), version);
CREATE TABLE IF NOT EXISTS approval_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject varchar(64) NOT NULL,
  subject_id uuid NOT NULL,
  title varchar(255) NOT NULL,
  subject_employee_id uuid,
  subject_user_id uuid,
  requested_by uuid NOT NULL,
  chain_id uuid REFERENCES approval_chains (id),
  -- The steps as they were when the request was made.
  steps jsonb NOT NULL,
  current_step integer NOT NULL DEFAULT 0,
  override_permission varchar(64),
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','cancelled')),
  step_started_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS approval_requests_open_uq
  ON approval_requests (subject, subject_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON approval_requests (status, created_at);
CREATE TABLE IF NOT EXISTS approval_assignees (
  request_id uuid NOT NULL REFERENCES approval_requests (id),
  step integer NOT NULL,
  user_id uuid NOT NULL,
  escalated boolean NOT NULL DEFAULT false,
  PRIMARY KEY (request_id, step, user_id)
);
CREATE INDEX IF NOT EXISTS idx_approval_assignees_user ON approval_assignees (user_id);
-- Append-only.
CREATE TABLE IF NOT EXISTS approval_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES approval_requests (id),
  step integer NOT NULL,
  action varchar(16) NOT NULL CHECK (action IN ('approve','reject','cancel','remind','escalate')),
  actor_id uuid,
  note varchar(500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS approval_actions_decision_uq
  ON approval_actions (request_id, step) WHERE action IN ('approve','reject');
CREATE INDEX IF NOT EXISTS idx_approval_actions_request ON approval_actions (request_id, created_at);
