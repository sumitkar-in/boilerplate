-- Cost centres as line allocations (ADR 0095). A posted line may be split over cost centres; the split is
-- append-only like the line itself, and when a line has any split it must add up to the line's amount.

CREATE TABLE IF NOT EXISTS ac_cost_centres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(64) NOT NULL,
  name varchar(255) NOT NULL,
  parent_id uuid REFERENCES ac_cost_centres(id) ON DELETE RESTRICT CHECK (parent_id <> id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_cost_centres_code_uq ON ac_cost_centres (lower(code));

CREATE TABLE IF NOT EXISTS ac_voucher_line_cost_centres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_id uuid NOT NULL,
  line_no smallint NOT NULL,
  cost_centre_id uuid NOT NULL REFERENCES ac_cost_centres(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 9000000000000000000),
  currency char(3) NOT NULL,
  UNIQUE (voucher_id, line_no, cost_centre_id),
  FOREIGN KEY (voucher_id, line_no) REFERENCES ac_voucher_lines (voucher_id, line_no) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS ac_vlcc_centre_idx ON ac_voucher_line_cost_centres (cost_centre_id, voucher_id);

DROP TRIGGER IF EXISTS ac_vlcc_immutable ON ac_voucher_line_cost_centres;
CREATE TRIGGER ac_vlcc_immutable BEFORE UPDATE OR DELETE ON ac_voucher_line_cost_centres
  FOR EACH ROW EXECUTE FUNCTION ac_block_mutation();
DROP TRIGGER IF EXISTS ac_vlcc_no_truncate ON ac_voucher_line_cost_centres;
CREATE TRIGGER ac_vlcc_no_truncate BEFORE TRUNCATE ON ac_voucher_line_cost_centres
  FOR EACH STATEMENT EXECUTE FUNCTION ac_block_mutation();

CREATE OR REPLACE FUNCTION ac_check_line_cost_centres() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE allocated numeric; line ac_voucher_lines%ROWTYPE;
BEGIN
  SELECT * INTO line FROM ac_voucher_lines WHERE voucher_id = NEW.voucher_id AND line_no = NEW.line_no;
  SELECT COALESCE(sum(amount_minor), 0) INTO allocated FROM ac_voucher_line_cost_centres
    WHERE voucher_id = NEW.voucher_id AND line_no = NEW.line_no;
  IF allocated <> line.debit_minor + line.credit_minor THEN
    RAISE EXCEPTION 'Cost centre amounts of line % (%) must add up to the line amount (%)',
      NEW.line_no, allocated, line.debit_minor + line.credit_minor USING ERRCODE = '23514';
  END IF;
  IF NEW.currency <> line.currency THEN
    RAISE EXCEPTION 'Cost centre currency differs from the line currency' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS ac_vlcc_adds_up ON ac_voucher_line_cost_centres;
CREATE CONSTRAINT TRIGGER ac_vlcc_adds_up AFTER INSERT ON ac_voucher_line_cost_centres
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ac_check_line_cost_centres();

-- Which ledger natures may carry a cost centre. Null means the default declared in domain/cost-centre.ts.
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS cost_centre_natures text[]
  CHECK (cost_centre_natures IS NULL OR cardinality(cost_centre_natures) BETWEEN 1 AND 5);
