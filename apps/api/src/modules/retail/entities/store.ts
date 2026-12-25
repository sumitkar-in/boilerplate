import {
  boolean,
  date,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { StoreOrderContent } from '../domain/store-order';

const at = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const retailStoreConnection = pgTable('retail_store_connections', {
  id: uuid('id').primaryKey().defaultRandom(),
  provider: varchar('provider', { length: 16 }).notNull(),
  name: varchar('name', { length: 80 }).notNull(),
  secretEnc: text('secret_enc').notNull(),
  modeId: uuid('mode_id').notNull(),
  branchId: uuid('branch_id'),
  warehouseId: uuid('warehouse_id'),
  shippingItemId: uuid('shipping_item_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: at('created_at'),
});

export const retailStoreOrder = pgTable('retail_store_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  connectionId: uuid('connection_id').notNull(),
  externalId: varchar('external_id', { length: 64 }).notNull(),
  number: varchar('number', { length: 64 }).notNull(),
  orderedOn: date('ordered_on', { mode: 'string' }).notNull(),
  content: jsonb('content').$type<StoreOrderContent>().notNull(),
  paid: boolean('paid').notNull(),
  cancelled: boolean('cancelled').notNull().default(false),
  partRefunded: boolean('part_refunded').notNull().default(false),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull(),
  ignored: boolean('ignored').notNull().default(false),
  problem: varchar('problem', { length: 500 }),
  billId: uuid('bill_id'),
  receivedAt: at('received_at'),
  updatedAt: at('updated_at'),
});
