-- Sealed values are longer than the plain ones. value_hash finds duplicates without opening them.
ALTER TABLE hr_identifiers ALTER COLUMN value TYPE text;
ALTER TABLE hr_identifiers ADD COLUMN IF NOT EXISTS value_hash char(64);
CREATE INDEX IF NOT EXISTS idx_hr_identifiers_kind_hash ON hr_identifiers (kind, value_hash);
