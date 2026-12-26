-- A company's identity provider provisions people over SCIM. One token per company; only its hash is kept.
CREATE TABLE IF NOT EXISTS scim_tokens (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  prefix varchar(12) NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
-- What the directory says about a person in this company. The account itself may belong to others too.
CREATE TABLE IF NOT EXISTS scim_users (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  external_id varchar(255),
  display_name varchar(255),
  saved_role tenant_role,
  saved_role_key text,
  saved_status membership_status,
  PRIMARY KEY (tenant_id, user_id)
);
