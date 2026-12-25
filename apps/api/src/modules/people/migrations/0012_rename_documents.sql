-- 0010 was released creating hr_documents before it was renamed (ADR 0117). Tenants from that shape are renamed.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
             WHERE table_schema = current_schema() AND table_name = 'hr_documents') THEN
    ALTER TABLE hr_documents RENAME TO hr_employee_documents;
    ALTER INDEX idx_hr_documents_employee RENAME TO idx_hr_employee_documents_employee;
    ALTER INDEX idx_hr_documents_expires RENAME TO idx_hr_employee_documents_expires;
  END IF;
END $$;
