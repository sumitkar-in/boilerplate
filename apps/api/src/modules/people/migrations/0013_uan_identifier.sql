-- The universal account number follows a person between employers, apart from the member id of one of them.
ALTER TABLE hr_identifiers DROP CONSTRAINT IF EXISTS hr_identifiers_kind_check;
ALTER TABLE hr_identifiers ADD CONSTRAINT hr_identifiers_kind_check
  CHECK (kind IN ('tax_id','national_id','provident_fund','uan','insurance','bank_account','bank_code'));
