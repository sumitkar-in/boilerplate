-- The person receiving an asset confirms it. Custody history is append-only, so the confirmation is its own
-- row, one per hand-over: a new hand-over starts unconfirmed.
CREATE TABLE IF NOT EXISTS assets_custody_acknowledgements (
  history_id uuid PRIMARY KEY REFERENCES assets_custody_history (id),
  acknowledged_by uuid NOT NULL,
  acknowledged_at timestamptz NOT NULL DEFAULT now()
);
