CREATE TABLE IF NOT EXISTS pf_rating_levels (
  score integer PRIMARY KEY CHECK (score BETWEEN 1 AND 10),
  label varchar(64) NOT NULL
);
INSERT INTO pf_rating_levels (score, label) VALUES
  (1, 'Needs improvement'),
  (2, 'Partly meets expectations'),
  (3, 'Meets expectations'),
  (4, 'Exceeds expectations'),
  (5, 'Outstanding')
ON CONFLICT (score) DO NOTHING;

CREATE TABLE IF NOT EXISTS pf_competencies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(96) NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true
);
INSERT INTO pf_competencies (name) VALUES
  ('Quality of work'), ('Ownership'), ('Communication'), ('Teamwork')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS pf_cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL UNIQUE,
  cadence varchar(16) NOT NULL,
  period_from date NOT NULL,
  period_to date NOT NULL,
  scale jsonb NOT NULL,
  competencies jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pf_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES pf_cycles (id),
  employee_id uuid NOT NULL,
  manager_id uuid,
  status varchar(16) NOT NULL DEFAULT 'open',
  final_score double precision,
  released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cycle_id, employee_id)
);
CREATE INDEX IF NOT EXISTS pf_reviews_employee_idx ON pf_reviews (employee_id);

CREATE TABLE IF NOT EXISTS pf_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES pf_reviews (id) ON DELETE CASCADE,
  assessor_id uuid NOT NULL,
  kind varchar(16) NOT NULL,
  ratings jsonb NOT NULL DEFAULT '[]',
  comment varchar(4000) NOT NULL DEFAULT '',
  submitted_at timestamptz,
  UNIQUE (review_id, assessor_id)
);
CREATE INDEX IF NOT EXISTS pf_assessments_assessor_idx ON pf_assessments (assessor_id);
