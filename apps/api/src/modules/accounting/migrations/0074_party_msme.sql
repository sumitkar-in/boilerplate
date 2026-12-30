-- What a supplier is registered as under the MSME law, and the credit days agreed with it in writing.
ALTER TABLE ac_party_details ADD COLUMN IF NOT EXISTS msme_class varchar(8)
  CHECK (msme_class IN ('micro', 'small', 'medium'));
ALTER TABLE ac_party_details ADD COLUMN IF NOT EXISTS agreed_credit_days smallint
  CHECK (agreed_credit_days BETWEEN 0 AND 365);
