-- Session list (11.9): where each refresh token was issued to.
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS ip varchar(64);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS user_agent varchar(200);
