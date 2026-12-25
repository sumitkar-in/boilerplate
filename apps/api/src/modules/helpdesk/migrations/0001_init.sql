CREATE TABLE IF NOT EXISTS hr_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(12) NOT NULL CHECK (kind IN ('request','grievance','feedback')),
  category varchar(24) NOT NULL,
  subject varchar(200) NOT NULL,
  body text NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','in_progress','resolved','closed')),
  assignee_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_tickets_employee ON hr_tickets (employee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hr_tickets_queue ON hr_tickets (kind, status, created_at DESC);
CREATE TABLE IF NOT EXISTS hr_ticket_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES hr_tickets(id),
  author_user_id uuid NOT NULL,
  body text NOT NULL,
  internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_hr_ticket_replies ON hr_ticket_replies (ticket_id, created_at);
