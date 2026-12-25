-- The facts a GST return needs that tax lines do not hold, written with the voucher (same transaction).
ALTER TABLE ac_party_tax_profiles ADD COLUMN supply_type varchar(10) NOT NULL DEFAULT 'regular';
ALTER TABLE ac_tax_settings ADD COLUMN lut_number varchar(32);
ALTER TABLE ac_tax_settings ADD COLUMN lut_valid_from date;
ALTER TABLE ac_tax_settings ADD COLUMN lut_valid_to date;

CREATE TABLE ac_tax_documents (
  voucher_id uuid PRIMARY KEY,
  kind varchar(16) NOT NULL,
  document_date date NOT NULL,
  party_id uuid,
  seller_gstin varchar(15),
  buyer_gstin varchar(15),
  place_of_supply varchar(32),
  supply_category varchar(16) NOT NULL,
  reverse_charge boolean NOT NULL DEFAULT false,
  original_voucher_id uuid,
  currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ac_tax_documents_date_idx ON ac_tax_documents (document_date, kind);

CREATE TABLE ac_tax_document_items (
  voucher_id uuid NOT NULL REFERENCES ac_tax_documents (voucher_id),
  item_no integer NOT NULL,
  tax_code_id uuid,
  rate_class varchar(16),
  rate_bp integer NOT NULL DEFAULT 0,
  hsn_code varchar(16),
  unit_code varchar(16),
  quantity numeric(18, 4),
  taxable_minor bigint NOT NULL,
  tax_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  PRIMARY KEY (voucher_id, item_no)
);
