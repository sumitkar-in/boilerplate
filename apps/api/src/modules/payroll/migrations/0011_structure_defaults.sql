-- The structure suggested for a grade or a department when someone's pay is first set. It only prefills the form:
-- changing it changes nobody's pay.
CREATE TABLE IF NOT EXISTS pr_structure_defaults (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope varchar(12) NOT NULL CHECK (scope IN ('grade','department')),
  scope_id uuid NOT NULL,
  structure_id uuid NOT NULL REFERENCES pr_structures(id),
  effective_from date NOT NULL,
  UNIQUE (scope, scope_id, effective_from)
);
