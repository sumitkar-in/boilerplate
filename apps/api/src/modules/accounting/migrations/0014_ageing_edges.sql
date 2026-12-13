-- R-6: the ageing bucket edges (days past due) are a tenant setting. Null means the built-in default, declared
-- once in domain/ageing.ts. The ascending, positive and range rules live in code (validateEdges); the database
-- only bounds how many there are.
ALTER TABLE ac_settings
  ADD COLUMN IF NOT EXISTS ageing_edges integer[]
  CHECK (ageing_edges IS NULL OR cardinality(ageing_edges) BETWEEN 1 AND 12);
