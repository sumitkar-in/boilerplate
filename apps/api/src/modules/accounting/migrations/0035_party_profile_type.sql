-- A person or a business. Left empty for parties made before this, unless their GSTIN already says business.
ALTER TABLE ac_parties ADD COLUMN profile_type varchar(12)
  CHECK (profile_type IN ('individual', 'business'));
UPDATE ac_parties SET profile_type = 'business'
  WHERE upper(btrim(tax_id)) ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$';
