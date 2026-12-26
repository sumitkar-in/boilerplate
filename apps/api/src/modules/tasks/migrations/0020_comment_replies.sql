-- One level of replies, and reactions. A removed comment leaves its replies standing on their own.
ALTER TABLE task_comments ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES task_comments(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS task_comment_reactions (
  comment_id uuid NOT NULL REFERENCES task_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kind varchar(16) NOT NULL,
  PRIMARY KEY (comment_id, user_id, kind)
);
