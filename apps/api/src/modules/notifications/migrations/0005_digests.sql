-- Who wants a summary by email, and the last day one was made for them. No row means none.
CREATE TABLE IF NOT EXISTS nt_digests (
  user_id uuid PRIMARY KEY,
  frequency varchar(10) NOT NULL CHECK (frequency IN ('daily', 'weekly')),
  last_period date,
  last_sent_at timestamptz
);
