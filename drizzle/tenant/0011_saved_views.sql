-- A person's saved list views: search, filters, sort and page size under a name. Private to the user who made
-- it. Also holds other per-person screen choices, such as which dashboard widgets to show.
CREATE TABLE IF NOT EXISTS saved_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  view_key varchar(80) NOT NULL,
  name varchar(80) NOT NULL,
  state jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS saved_views_name_uq ON saved_views (user_id, view_key, lower(name));
