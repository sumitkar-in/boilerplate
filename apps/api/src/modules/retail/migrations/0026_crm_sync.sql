-- The company's HubSpot account, to which customers are sent (ADR 0131). One row at most.
CREATE TABLE IF NOT EXISTS retail_crm_sync (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  token_enc text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  -- Customers changed after this are sent by the next run; empty sends everyone.
  synced_through timestamptz,
  last_run_at timestamptz,
  last_sent integer NOT NULL DEFAULT 0,
  last_error varchar(500),
  updated_at timestamptz NOT NULL DEFAULT now()
);
