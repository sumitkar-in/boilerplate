CREATE TABLE IF NOT EXISTS hr_employee_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  category varchar(16) NOT NULL,
  title varchar(255) NOT NULL,
  file_name varchar(255) NOT NULL,
  mime_type varchar(64) NOT NULL,
  size_bytes integer NOT NULL,
  storage_key varchar(512) NOT NULL,
  expires_on date,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_employee_documents_employee ON hr_employee_documents (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hr_employee_documents_expires ON hr_employee_documents (expires_on) WHERE expires_on IS NOT NULL;
ALTER TABLE hr_settings ADD COLUMN IF NOT EXISTS document_max_mb integer NOT NULL DEFAULT 5
  CHECK (document_max_mb BETWEEN 1 AND 10);
