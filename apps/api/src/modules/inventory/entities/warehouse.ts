import {
  boolean,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivWarehouse = pgTable('iv_warehouses', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  branchId: uuid('branch_id'),
  warehouseType: varchar('warehouse_type', { length: 16 })
    .notNull()
    .default('storage'),
  address: text('address'),
  city: varchar('city', { length: 120 }),
  pinCode: varchar('pin_code', { length: 16 }),
  contactPerson: varchar('contact_person', { length: 255 }),
  phone: varchar('phone', { length: 32 }),
  isDefault: boolean('is_default').notNull().default(false),
  isTransit: boolean('is_transit').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
