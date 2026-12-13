import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivDocument = pgTable('iv_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: varchar('type', { length: 24 }).notNull(),
  number: varchar('number', { length: 64 }).notNull(),
  documentDate: date('document_date', { mode: 'string' }).notNull(),
  branchId: uuid('branch_id'),
  narration: varchar('narration', { length: 500 }),
  currency: char('currency', { length: 3 }).notNull(),
  sourceType: varchar('source_type', { length: 32 }),
  sourceId: uuid('source_id'),
  idempotencyKey: varchar('idempotency_key', { length: 100 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  reversalOfId: uuid('reversal_of_id'),
  /** The accounting voucher this document posted, when the tenant has Accounting on. */
  voucherId: uuid('voucher_id'),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ivStockMove = pgTable('iv_stock_moves', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull(),
  lineNo: integer('line_no').notNull(),
  itemId: uuid('item_id').notNull(),
  warehouseId: uuid('warehouse_id').notNull(),
  /** The lot a tracked item's move belongs to. */
  lotId: uuid('lot_id'),
  qtyDelta: bigint('qty_delta', { mode: 'bigint' }).notNull(),
  valueDeltaMinor: bigint('value_delta_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  moveDate: date('move_date', { mode: 'string' }).notNull(),
});

export const ivStockLevel = pgTable('iv_stock_levels', {
  itemId: uuid('item_id').notNull(),
  warehouseId: uuid('warehouse_id').notNull(),
  qtyOnHand: bigint('qty_on_hand', { mode: 'bigint' }).notNull(),
  valueMinor: bigint('value_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
});
