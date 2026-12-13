import {
  bigint,
  char,
  date,
  pgTable,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/**
 * Append-only match of a settlement line against a bill (triggers reject UPDATE, DELETE, TRUNCATE).
 * A row with `reversalOfId` set undoes the allocation it points at.
 */
export const acBillAllocation = pgTable('ac_bill_allocations', {
  id: uuid('id').primaryKey().defaultRandom(),
  billId: uuid('bill_id').notNull(),
  settlementVoucherId: uuid('settlement_voucher_id').notNull(),
  settlementLineNo: smallint('settlement_line_no').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  allocatedOn: date('allocated_on', { mode: 'string' }).notNull(),
  batchKey: varchar('batch_key', { length: 160 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  reversalOfId: uuid('reversal_of_id'),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
