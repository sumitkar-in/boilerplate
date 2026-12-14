-- Validate the existing registry before changing any mappings. Never truncate or rename.
ALTER TABLE tenants ADD CONSTRAINT tenant_schema_identity CHECK (
  schema_name ~ '^tenant_[a-z0-9_]+$' AND octet_length(schema_name) <= 63
);

CREATE TABLE two_factor_enrollments (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  ciphertext text NOT NULL,
  expires_at timestamptz NOT NULL
);
-- Unconfirmed legacy seeds are not authenticators. A fresh enrollment is required.
UPDATE users SET two_factor_secret = NULL WHERE NOT two_factor_enabled AND two_factor_secret IS NOT NULL;

-- A schema is assigned once. Changing the display slug never rebinds it.
CREATE FUNCTION prevent_schema_reassignment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.schema_name IS DISTINCT FROM OLD.schema_name THEN
    RAISE EXCEPTION 'Tenant schema mapping is immutable';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_tenant_schema BEFORE UPDATE OF schema_name ON tenants
FOR EACH ROW EXECUTE FUNCTION prevent_schema_reassignment();

CREATE TABLE factor_changes (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  changed_at timestamptz NOT NULL
);

-- Retain a minimal receipt without names, slugs, or tenant content.
CREATE TABLE tenant_deletion_receipts (
  tenant_id uuid PRIMARY KEY,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
