-- HR's own files stay hidden from the employee until HR shares them.
ALTER TABLE hr_employee_documents ADD COLUMN IF NOT EXISTS shared_with_employee boolean NOT NULL DEFAULT false;
