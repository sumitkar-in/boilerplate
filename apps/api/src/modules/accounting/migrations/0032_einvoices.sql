-- What was sent to the e-invoice and e-way bill systems for a document.
CREATE TABLE IF NOT EXISTS ac_einvoices (
  voucher_id uuid NOT NULL REFERENCES ac_vouchers(id),
  doc_type varchar(10) NOT NULL CHECK (doc_type IN ('einvoice', 'ewaybill')),
  status varchar(10) NOT NULL CHECK (status IN ('pending', 'generated', 'failed')),
  reference varchar(128),
  ack_no varchar(64),
  signed_qr text,
  valid_upto varchar(32),
  error varchar(500),
  transport jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (voucher_id, doc_type)
);
