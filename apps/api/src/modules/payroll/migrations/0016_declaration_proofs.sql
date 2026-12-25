-- Which employee document backs which claim: a deduction code, a rent period's id, or the earlier employer.
CREATE TABLE IF NOT EXISTS pr_declaration_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  declaration_id uuid NOT NULL REFERENCES pr_declarations (id) ON DELETE CASCADE,
  claim varchar(40) NOT NULL,
  document_id uuid NOT NULL,
  file_name varchar(160) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
