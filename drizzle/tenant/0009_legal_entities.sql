-- Further companies run inside the tenant, each made of branches. A branch with none belongs to the main company
-- (company_profile), as does anything posted with no branch.
CREATE TABLE IF NOT EXISTS legal_entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  gstin varchar(15),
  pan_number varchar(10),
  jurisdiction_code varchar(32),
  address text,
  city varchar(120),
  pin_code varchar(16),
  phone varchar(32),
  email varchar(255),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_legal_entities_code_lower ON legal_entities (lower(code));
ALTER TABLE branches ADD COLUMN IF NOT EXISTS entity_id uuid REFERENCES legal_entities (id) ON DELETE RESTRICT;
