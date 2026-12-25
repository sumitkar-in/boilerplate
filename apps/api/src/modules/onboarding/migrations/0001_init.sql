-- Onboarding: checklists, journeys and their tasks, letters, policies and reviews.
CREATE TABLE IF NOT EXISTS onb_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS onb_template_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES onb_templates(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  kind varchar(16) NOT NULL,
  assigned_to varchar(16) NOT NULL,
  -- Days from the joining date; negative is before it.
  due_days integer NOT NULL DEFAULT 0,
  is_required boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS onb_template_tasks_template_idx ON onb_template_tasks (template_id, sort_order);

CREATE TABLE IF NOT EXISTS onb_journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  template_id uuid REFERENCES onb_templates(id) ON DELETE SET NULL,
  joining_date date NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'active',
  started_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS onb_journeys_one_active_idx ON onb_journeys (employee_id) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS onb_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES onb_journeys(id) ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  kind varchar(16) NOT NULL,
  assigned_to varchar(16) NOT NULL,
  assignee_user_id uuid,
  due_on date NOT NULL,
  starts_at timestamptz,
  is_required boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  status varchar(16) NOT NULL DEFAULT 'pending',
  completed_at timestamptz,
  completed_by uuid
);
CREATE INDEX IF NOT EXISTS onb_tasks_journey_idx ON onb_tasks (journey_id, sort_order);
CREATE INDEX IF NOT EXISTS onb_tasks_assignee_idx ON onb_tasks (assignee_user_id, status);

CREATE TABLE IF NOT EXISTS onb_letter_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(16) NOT NULL,
  name varchar(255) NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The text is copied at issue, so editing a template never changes a letter already sent.
CREATE TABLE IF NOT EXISTS onb_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL,
  title varchar(255) NOT NULL,
  body text NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'issued',
  issued_by uuid NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  accepted_name varchar(255),
  accepted_at timestamptz,
  accepted_ip varchar(64)
);
CREATE INDEX IF NOT EXISTS onb_letters_employee_idx ON onb_letters (employee_id);

CREATE TABLE IF NOT EXISTS onb_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(16) NOT NULL,
  title varchar(255) NOT NULL,
  body text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  -- Shared by every version of one text.
  policy_key uuid NOT NULL DEFAULT gen_random_uuid(),
  status varchar(16) NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS onb_policies_one_draft_idx ON onb_policies (policy_key) WHERE status = 'draft';
CREATE UNIQUE INDEX IF NOT EXISTS onb_policies_one_published_idx ON onb_policies (policy_key) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS onb_acknowledgements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid NOT NULL REFERENCES onb_policies(id),
  employee_id uuid NOT NULL,
  accepted_name varchar(255) NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  accepted_ip varchar(64),
  UNIQUE (policy_id, employee_id)
);

CREATE TABLE IF NOT EXISTS onb_asset_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL,
  employee_id uuid NOT NULL,
  accepted_name varchar(255) NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id, employee_id)
);

CREATE TABLE IF NOT EXISTS onb_document_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL UNIQUE,
  employee_id uuid NOT NULL,
  decision varchar(16) NOT NULL,
  reason varchar(500) NOT NULL DEFAULT '',
  reviewed_by uuid NOT NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

-- A bank or ID number a person typed for themself waits here, encrypted, until somebody else approves it.
CREATE TABLE IF NOT EXISTS onb_identifier_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(32) NOT NULL,
  value text NOT NULL,
  masked varchar(64) NOT NULL,
  reason varchar(500) NOT NULL DEFAULT '',
  status varchar(16) NOT NULL DEFAULT 'pending',
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid,
  decided_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS onb_identifier_requests_open_idx ON onb_identifier_requests (employee_id, kind) WHERE status = 'pending';
