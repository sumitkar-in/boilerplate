CREATE TABLE IF NOT EXISTS pf_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  parent_id uuid REFERENCES pf_goals (id) ON DELETE CASCADE,
  kind varchar(16) NOT NULL DEFAULT 'goal',
  title varchar(200) NOT NULL,
  description varchar(2000) NOT NULL DEFAULT '',
  unit varchar(24) NOT NULL DEFAULT '',
  start_value double precision NOT NULL DEFAULT 0,
  target_value double precision NOT NULL DEFAULT 100,
  current_value double precision NOT NULL DEFAULT 0,
  weight integer NOT NULL DEFAULT 0 CHECK (weight BETWEEN 0 AND 100),
  due_on date,
  status varchar(16) NOT NULL DEFAULT 'active',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pf_goals_employee_idx ON pf_goals (employee_id);

CREATE TABLE IF NOT EXISTS pf_goal_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES pf_goals (id) ON DELETE CASCADE,
  value double precision NOT NULL,
  note varchar(1000) NOT NULL DEFAULT '',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pf_goal_updates_goal_idx ON pf_goal_updates (goal_id);
