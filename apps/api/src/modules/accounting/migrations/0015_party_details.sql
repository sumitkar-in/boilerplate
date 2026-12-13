-- P-1: how a party is registered and where to reach it. Kept apart from ac_parties so the posting-critical row
-- stays small. registration_type is null until chosen (existing parties); the allowed values and their tax id
-- rules are rule data checked on write, so there is no CHECK here and existing rows stay valid.
-- contact_person, address, city and postal_code are PII: never logged or audited.
CREATE TABLE ac_party_details (
  party_id uuid PRIMARY KEY REFERENCES ac_parties (id) ON DELETE CASCADE,
  registration_type varchar(24),
  contact_person varchar(150),
  address varchar(2000),
  city varchar(100),
  postal_code varchar(16),
  updated_at timestamptz NOT NULL DEFAULT now()
);
