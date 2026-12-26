import {
  bigint,
  boolean,
  date,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acPettyCash = pgTable('ac_petty_cash', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  custodianUserId: uuid('custodian_user_id').notNull(),
  floatMinor: bigint('float_minor', { mode: 'bigint' }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acPettyCashCount = pgTable('ac_petty_cash_counts', {
  id: uuid('id').primaryKey().defaultRandom(),
  pettyCashId: uuid('petty_cash_id').notNull(),
  countDate: date('count_date', { mode: 'string' }).notNull(),
  bookMinor: bigint('book_minor', { mode: 'bigint' }).notNull(),
  countedMinor: bigint('counted_minor', { mode: 'bigint' }).notNull(),
  note: text('note'),
  draftId: uuid('draft_id'),
  countedBy: uuid('counted_by').notNull(),
  clientKey: varchar('client_key', { length: 128 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
