-- Forms that fill a project's request queue, by members or, through a secret link, by anyone.
CREATE TABLE IF NOT EXISTS task_request_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES task_projects(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL,
  intro varchar(2000) NOT NULL DEFAULT '',
  questions jsonb NOT NULL DEFAULT '[]'::jsonb,
  enabled boolean NOT NULL DEFAULT true,
  -- Only the hash is kept, so the link cannot be read back from the database.
  token_hash varchar(64) UNIQUE,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_request_forms_project ON task_request_forms (project_id);
ALTER TABLE task_requests ADD COLUMN IF NOT EXISTS form_id uuid REFERENCES task_request_forms(id) ON DELETE SET NULL;
