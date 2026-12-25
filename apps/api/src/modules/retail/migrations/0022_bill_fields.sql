-- Extra questions asked at billing (14.6). Answers are kept on the bill with their labels.
CREATE TABLE IF NOT EXISTS retail_bill_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label varchar(60) NOT NULL,
  type varchar(8) NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'number', 'date', 'select')),
  options jsonb NOT NULL DEFAULT '[]',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
