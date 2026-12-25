import {
  bigint,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivCountSheet = pgTable('iv_count_sheets', {
  id: uuid('id').primaryKey().defaultRandom(),
  warehouseId: uuid('warehouse_id').notNull(),
  sheetDate: date('sheet_date', { mode: 'string' }).notNull(),
  narration: varchar('narration', { length: 500 }),
  status: varchar('status', { length: 8 }).notNull().default('open'),
  documentId: uuid('document_id'),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ivCountLine = pgTable('iv_count_lines', {
  sheetId: uuid('sheet_id').notNull(),
  itemId: uuid('item_id').notNull(),
  systemQty: bigint('system_qty', { mode: 'bigint' }).notNull(),
  countedQty: bigint('counted_qty', { mode: 'bigint' }),
});

export const ivCountLot = pgTable('iv_count_lots', {
  sheetId: uuid('sheet_id').notNull(),
  itemId: uuid('item_id').notNull(),
  lotId: uuid('lot_id').notNull(),
  systemQty: bigint('system_qty', { mode: 'bigint' }).notNull(),
  countedQty: bigint('counted_qty', { mode: 'bigint' }),
});
