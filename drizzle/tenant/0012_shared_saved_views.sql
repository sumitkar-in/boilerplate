-- A view its owner lets the rest of the company use. Only the owner changes or removes it.
ALTER TABLE saved_views ADD COLUMN IF NOT EXISTS shared boolean NOT NULL DEFAULT false;
