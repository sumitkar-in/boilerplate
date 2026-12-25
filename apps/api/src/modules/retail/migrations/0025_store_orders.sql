-- Online shops that send us their orders (ADR 0130). No customer details are kept.
CREATE TABLE IF NOT EXISTS retail_store_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider varchar(16) NOT NULL CHECK (provider IN ('shopify', 'woocommerce')),
  name varchar(80) NOT NULL UNIQUE,
  secret_enc text NOT NULL,
  mode_id uuid NOT NULL REFERENCES retail_payment_modes(id),
  branch_id uuid,
  warehouse_id uuid,
  shipping_item_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS retail_store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES retail_store_connections(id) ON DELETE CASCADE,
  external_id varchar(64) NOT NULL,
  number varchar(64) NOT NULL,
  ordered_on date NOT NULL,
  content jsonb NOT NULL,
  paid boolean NOT NULL,
  -- Cancelled or wholly refunded in the shop, and partly refunded. Neither is cleared once set.
  cancelled boolean NOT NULL DEFAULT false,
  part_refunded boolean NOT NULL DEFAULT false,
  -- When the shop last changed it: an older delivery never replaces newer figures.
  changed_at timestamptz NOT NULL,
  ignored boolean NOT NULL DEFAULT false,
  problem varchar(500),
  bill_id uuid,
  received_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connection_id, external_id)
);
CREATE INDEX IF NOT EXISTS retail_store_orders_received_idx ON retail_store_orders (received_at);
