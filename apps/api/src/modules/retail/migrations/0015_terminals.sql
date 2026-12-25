CREATE TABLE IF NOT EXISTS retail_terminals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(64) NOT NULL,
  branch_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_terminals_name ON retail_terminals
  (coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
ALTER TABLE retail_register_sessions ADD COLUMN terminal_id uuid REFERENCES retail_terminals (id);
ALTER TABLE retail_bills ADD COLUMN returned_by uuid;
