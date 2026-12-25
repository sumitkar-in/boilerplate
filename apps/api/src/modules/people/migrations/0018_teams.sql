-- A team cuts across departments. Membership is dated, and a person may be in several.
CREATE TABLE IF NOT EXISTS hr_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(128) NOT NULL,
  lead_employee_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_teams_name_uq ON hr_teams (lower(name));
CREATE TABLE IF NOT EXISTS hr_team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES hr_teams (id),
  employee_id uuid NOT NULL,
  from_date date NOT NULL,
  to_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date IS NULL OR to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS idx_hr_team_members_team ON hr_team_members (team_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_team_members_open ON hr_team_members (team_id, employee_id) WHERE to_date IS NULL;
