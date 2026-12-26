-- "When this happens to a task, do that", per project. Each rule acts with its owner's access.
CREATE TABLE IF NOT EXISTS task_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  name varchar(80) NOT NULL,
  trigger varchar(20) NOT NULL CHECK (trigger IN ('created', 'status_changed', 'overdue', 'in_status_for')),
  trigger_status varchar(32),
  trigger_hours integer,
  conditions jsonb NOT NULL DEFAULT '{}',
  actions jsonb NOT NULL,
  owner_user_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  -- Where round-robin assignment has got to.
  turn integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_rules_project ON task_rules (project_id);

CREATE TABLE IF NOT EXISTS task_rule_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL REFERENCES task_rules(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  -- The event, or the waiting period, this run answers. Unique, so it is answered once.
  run_key varchar(120) NOT NULL,
  outcome varchar(10) NOT NULL DEFAULT 'done' CHECK (outcome IN ('done', 'refused', 'skipped')),
  detail varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule_id, task_id, run_key)
);
CREATE INDEX IF NOT EXISTS idx_task_rule_runs_recent ON task_rule_runs (rule_id, created_at DESC);
