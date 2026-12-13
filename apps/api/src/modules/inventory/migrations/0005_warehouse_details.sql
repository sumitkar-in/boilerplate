-- Warehouse type and contact details for the warehouse list. The in-transit warehouse is type transit.
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS warehouse_type varchar(16) NOT NULL DEFAULT 'storage'
  CHECK (warehouse_type IN ('main', 'storage', 'kitchen', 'cold_storage', 'transit'));
UPDATE iv_warehouses SET warehouse_type = 'transit' WHERE is_transit AND warehouse_type <> 'transit';
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS address text;
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS city varchar(120);
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS pin_code varchar(16);
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS contact_person varchar(255);
ALTER TABLE iv_warehouses ADD COLUMN IF NOT EXISTS phone varchar(32);
