-- Recurring entries: a template is a copy of a voucher draft, and each due date makes one new draft.
CREATE TABLE IF NOT EXISTS ac_recurring_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('journal', 'payment', 'expense', 'income')),
  payload jsonb NOT NULL,
  frequency varchar(10) NOT NULL
    CHECK (frequency IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly')),
  start_date date NOT NULL,
  end_date date CHECK (end_date >= start_date),
  next_date date,
  occurrences integer NOT NULL DEFAULT 0,
  auto_post boolean NOT NULL DEFAULT false,
  paused boolean NOT NULL DEFAULT false,
  last_error text,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ac_recurring_due ON ac_recurring_templates (next_date) WHERE NOT paused;
CREATE TABLE IF NOT EXISTS ac_recurring_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES ac_recurring_templates(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  draft_id uuid REFERENCES ac_voucher_drafts(id),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, due_date)
);
