-- Pages of the Documents module a task refers to. Only the id: the page stays theirs.
CREATE TABLE IF NOT EXISTS task_documents (
  task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, document_id)
);
