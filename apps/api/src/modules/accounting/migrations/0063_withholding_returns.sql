-- PAN (sealed), lower-rate certificates, challans and what was issued to payees.
CREATE TABLE IF NOT EXISTS ac_party_pan (
  party_id uuid PRIMARY KEY REFERENCES ac_parties(id) ON DELETE CASCADE,
  pan_sealed text NOT NULL,
  pan_masked varchar(10) NOT NULL,
  payee_type varchar(16) NOT NULL,
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ac_withholding_certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES ac_parties(id),
  section_code varchar(32) NOT NULL,
  reference varchar(64) NOT NULL,
  rate_bp integer NOT NULL CHECK (rate_bp >= 0 AND rate_bp <= 10000),
  valid_from date NOT NULL,
  valid_to date NOT NULL CHECK (valid_to >= valid_from),
  limit_minor bigint NOT NULL CHECK (limit_minor > 0),
  currency char(3) NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE ac_withholding_entries
  ADD COLUMN IF NOT EXISTS certificate_id uuid REFERENCES ac_withholding_certificates(id),
  ADD COLUMN IF NOT EXISTS certificate_base_minor bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS ac_tax_challans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind varchar(3) NOT NULL,
  challan_no varchar(32) NOT NULL,
  bank_code varchar(16),
  paid_on date NOT NULL,
  tax_minor bigint NOT NULL,
  interest_minor bigint NOT NULL DEFAULT 0,
  late_fee_minor bigint NOT NULL DEFAULT 0,
  currency char(3) NOT NULL,
  draft_id uuid NOT NULL REFERENCES ac_voucher_drafts(id),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ac_tax_challan_entries (
  challan_id uuid NOT NULL REFERENCES ac_tax_challans(id),
  voucher_id uuid NOT NULL,
  PRIMARY KEY (challan_id, voucher_id)
);
CREATE INDEX IF NOT EXISTS ac_tax_challan_entries_voucher_idx
  ON ac_tax_challan_entries (voucher_id);
CREATE TABLE IF NOT EXISTS ac_withholding_issued (
  party_id uuid NOT NULL REFERENCES ac_parties(id),
  kind varchar(3) NOT NULL,
  year_start date NOT NULL,
  quarter smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  issued_on date NOT NULL,
  reference varchar(64),
  recorded_by uuid NOT NULL,
  PRIMARY KEY (party_id, kind, year_start, quarter)
);
