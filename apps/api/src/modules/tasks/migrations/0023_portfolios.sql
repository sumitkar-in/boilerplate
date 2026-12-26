-- Projects grouped for a joint view of progress and health.
CREATE TABLE IF NOT EXISTS task_portfolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_task_portfolios_name ON task_portfolios (lower(name));
CREATE TABLE IF NOT EXISTS task_portfolio_projects (
  portfolio_id uuid NOT NULL REFERENCES task_portfolios(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  PRIMARY KEY (portfolio_id, project_id)
);
