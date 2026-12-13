-- CRM tables (tenant schema). Keep in sync with entities/*.ts. Money: amount_minor bigint + currency char(3).

CREATE TABLE IF NOT EXISTS crm_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  industry varchar(128),
  website varchar(255),
  phone varchar(32),
  email varchar(320),
  notes text,
  accounting_party_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  email varchar(320),
  phone varchar(32),
  title varchar(128),
  account_id uuid REFERENCES crm_accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_contacts_account ON crm_contacts (account_id);

CREATE TABLE IF NOT EXISTS crm_pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS crm_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pipeline_id uuid NOT NULL REFERENCES crm_pipelines(id) ON DELETE CASCADE,
  name varchar(255) NOT NULL,
  position integer NOT NULL DEFAULT 0,
  probability integer NOT NULL DEFAULT 0,
  is_won boolean NOT NULL DEFAULT false,
  is_lost boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_stages_pipeline ON crm_stages (pipeline_id, position);

CREATE TABLE IF NOT EXISTS crm_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  email varchar(320),
  phone varchar(32),
  company varchar(255),
  source varchar(128),
  status varchar(16) NOT NULL DEFAULT 'new',
  owner_id uuid,
  converted_account_id uuid REFERENCES crm_accounts(id) ON DELETE SET NULL,
  converted_contact_id uuid REFERENCES crm_contacts(id) ON DELETE SET NULL,
  converted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_leads_status ON crm_leads (status);

CREATE TABLE IF NOT EXISTS crm_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(255) NOT NULL,
  account_id uuid REFERENCES crm_accounts(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES crm_contacts(id) ON DELETE SET NULL,
  pipeline_id uuid NOT NULL REFERENCES crm_pipelines(id) ON DELETE RESTRICT,
  stage_id uuid NOT NULL REFERENCES crm_stages(id) ON DELETE RESTRICT,
  rank varchar(64) NOT NULL,
  amount_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  expected_close date,
  status varchar(16) NOT NULL DEFAULT 'open',
  owner_id uuid,
  lead_id uuid REFERENCES crm_leads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_deals_stage_rank ON crm_deals (stage_id, rank COLLATE "C");

CREATE TABLE IF NOT EXISTS crm_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type varchar(16) NOT NULL,
  subject varchar(255) NOT NULL,
  due_at timestamptz,
  done boolean NOT NULL DEFAULT false,
  entity_type varchar(16) NOT NULL,
  entity_id uuid NOT NULL,
  owner_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_activities_entity ON crm_activities (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS crm_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body text NOT NULL,
  entity_type varchar(16) NOT NULL,
  entity_id uuid NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crm_notes_entity ON crm_notes (entity_type, entity_id);

