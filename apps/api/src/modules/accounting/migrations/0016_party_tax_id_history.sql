-- P-2: every change of a party's tax id, append-only. Written by the service in the same transaction as the
-- change. Holds PII (the ids): never logged, and the audit entry names the party only. The first row's
-- previous_tax_id is the value the party was created with. A party with history cannot be deleted
-- (deactivate it), so the history never loses its party.
CREATE TABLE IF NOT EXISTS ac_party_tax_id_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES ac_parties (id) ON DELETE RESTRICT,
  previous_tax_id varchar(64),
  new_tax_id varchar(64),
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (previous_tax_id IS DISTINCT FROM new_tax_id)
);
CREATE INDEX IF NOT EXISTS ac_party_tax_id_history_party_idx ON ac_party_tax_id_history (party_id, created_at DESC);

CREATE OR REPLACE FUNCTION ac_block_party_history_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  RAISE EXCEPTION 'The party tax id history is append-only: % on % is not allowed', TG_OP, TG_TABLE_NAME
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER IF EXISTS ac_party_tax_id_history_immutable ON ac_party_tax_id_history;
CREATE TRIGGER ac_party_tax_id_history_immutable BEFORE UPDATE OR DELETE ON ac_party_tax_id_history
  FOR EACH ROW EXECUTE FUNCTION ac_block_party_history_mutation();
DROP TRIGGER IF EXISTS ac_party_tax_id_history_no_truncate ON ac_party_tax_id_history;
CREATE TRIGGER ac_party_tax_id_history_no_truncate BEFORE TRUNCATE ON ac_party_tax_id_history
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_party_history_mutation();
