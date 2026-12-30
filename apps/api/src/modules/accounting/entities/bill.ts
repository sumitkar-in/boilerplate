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

/** Insert-only (triggers reject UPDATE, DELETE and TRUNCATE). Outstanding is derived, never stored. */
export const acBill = pgTable('ac_bills', {
  id: uuid('id').primaryKey().defaultRandom(),
  partyId: uuid('party_id').notNull(),
  direction: varchar('direction', { length: 10 }).notNull(),
  voucherId: uuid('voucher_id').notNull(),
  lineNo: smallint('line_no').notNull(),
  billNo: varchar('bill_no', { length: 64 }).notNull(),
  billDate: date('bill_date', { mode: 'string' }).notNull(),
  /** The date on the supplier's invoice; null when it is the bill date. */
  documentDate: date('document_date', { mode: 'string' }),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
