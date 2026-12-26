-- The order of the product backlog, apart from a card's place in its board column.
CREATE SEQUENCE IF NOT EXISTS task_backlog_rank_seq;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS backlog_rank double precision;
-- Existing tasks keep the order they were created in.
WITH ordered AS (
  SELECT id, row_number() OVER (ORDER BY created_at, id) AS n FROM tasks WHERE backlog_rank IS NULL
)
UPDATE tasks SET backlog_rank = ordered.n FROM ordered WHERE tasks.id = ordered.id;
SELECT setval('task_backlog_rank_seq', coalesce((SELECT max(backlog_rank) FROM tasks), 0)::bigint + 1, false);
ALTER TABLE tasks ALTER COLUMN backlog_rank SET DEFAULT nextval('task_backlog_rank_seq');
ALTER TABLE tasks ALTER COLUMN backlog_rank SET NOT NULL;
