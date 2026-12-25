import {
  bigint,
  char,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const amount = (name: string) => bigint(name, { mode: 'bigint' }).notNull();
const created = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const acFxDocument = pgTable('ac_fx_documents', {
  voucherId: uuid('voucher_id').primaryKey(),
  currency: char('currency', { length: 3 }).notNull(),
  rate: varchar('rate', { length: 32 }).notNull(),
  foreignMinor: amount('foreign_minor'),
  createdAt: created(),
});

export const acFxSettlement = pgTable('ac_fx_settlements', {
  voucherId: uuid('voucher_id').primaryKey(),
  billVoucherId: uuid('bill_voucher_id').notNull(),
  allocationId: uuid('allocation_id').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  rate: varchar('rate', { length: 32 }).notNull(),
  foreignMinor: amount('foreign_minor'),
  idempotencyKey: varchar('idempotency_key', { length: 160 }).notNull(),
  requestHash: char('request_hash', { length: 64 }).notNull(),
  createdAt: created(),
});
