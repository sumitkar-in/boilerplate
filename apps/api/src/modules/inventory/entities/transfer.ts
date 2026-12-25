import {
  bigint,
  date,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivTransfer = pgTable('iv_transfers', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: varchar('number', { length: 64 }).notNull(),
  fromWarehouseId: uuid('from_warehouse_id').notNull(),
  toWarehouseId: uuid('to_warehouse_id').notNull(),
  fromBranchId: uuid('from_branch_id').notNull(),
  toBranchId: uuid('to_branch_id').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('dispatched'),
  narration: varchar('narration', { length: 500 }),
  dispatchDocumentId: uuid('dispatch_document_id').notNull(),
  dispatchDate: date('dispatch_date', { mode: 'string' }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ivTransferLine = pgTable(
  'iv_transfer_lines',
  {
    transferId: uuid('transfer_id').notNull(),
    itemId: uuid('item_id').notNull(),
    qtySent: bigint('qty_sent', { mode: 'bigint' }).notNull(),
    qtyReceived: bigint('qty_received', { mode: 'bigint' })
      .notNull()
      .default(0n),
    qtyShort: bigint('qty_short', { mode: 'bigint' }).notNull().default(0n),
    valueSentMinor: bigint('value_sent_minor', { mode: 'bigint' }).notNull(),
    valueReleasedMinor: bigint('value_released_minor', { mode: 'bigint' })
      .notNull()
      .default(0n),
  },
  (t) => [primaryKey({ columns: [t.transferId, t.itemId] })],
);

export const ivTransferEvent = pgTable('iv_transfer_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  transferId: uuid('transfer_id').notNull(),
  status: varchar('status', { length: 20 }).notNull(),
  documentId: uuid('document_id').notNull(),
  reason: varchar('reason', { length: 500 }),
  actor: uuid('actor'),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

export const ivTransferLot = pgTable(
  'iv_transfer_lots',
  {
    transferId: uuid('transfer_id').notNull(),
    itemId: uuid('item_id').notNull(),
    lotId: uuid('lot_id').notNull(),
    qtySent: bigint('qty_sent', { mode: 'bigint' }).notNull(),
    qtyReceived: bigint('qty_received', { mode: 'bigint' })
      .notNull()
      .default(0n),
    qtyShort: bigint('qty_short', { mode: 'bigint' }).notNull().default(0n),
    valueSentMinor: bigint('value_sent_minor', { mode: 'bigint' }).notNull(),
    valueReleasedMinor: bigint('value_released_minor', { mode: 'bigint' })
      .notNull()
      .default(0n),
  },
  (t) => [primaryKey({ columns: [t.transferId, t.lotId] })],
);
