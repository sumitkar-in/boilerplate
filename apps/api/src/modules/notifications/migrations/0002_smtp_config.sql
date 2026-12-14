-- One SMTP configuration per tenant. The password is stored sealed (AES-256-GCM), never as text.
CREATE TABLE IF NOT EXISTS nt_smtp_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  host varchar(255) NOT NULL,
  port integer NOT NULL CHECK (port BETWEEN 1 AND 65535),
  secure boolean NOT NULL DEFAULT false,
  username varchar(255),
  password_enc text,
  from_email varchar(320) NOT NULL,
  from_name varchar(255),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
