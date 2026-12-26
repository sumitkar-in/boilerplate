-- How many days apart a statement line and a book entry may be to be suggested together (REC-1).
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS bank_match_days integer NOT NULL DEFAULT 3
  CHECK (bank_match_days BETWEEN 0 AND 60);
