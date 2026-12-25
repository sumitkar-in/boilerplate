CREATE TABLE IF NOT EXISTS ac_party_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES ac_parties(id) ON DELETE CASCADE,
  label varchar(60) NOT NULL,
  address varchar(2000) NOT NULL,
  city varchar(100),
  postal_code varchar(16),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_party_addresses_party ON ac_party_addresses (party_id);
CREATE TABLE IF NOT EXISTS ac_party_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_party_groups_name ON ac_party_groups (lower(name));
ALTER TABLE ac_parties ADD COLUMN group_id uuid REFERENCES ac_party_groups(id) ON DELETE SET NULL;
