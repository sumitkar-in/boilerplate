import {
  bigint,
  char,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const lnEvent = pgTable('ln_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull(),
  type: varchar('type', { length: 12 }).notNull(),
  eventDate: date('event_date', { mode: 'string' }).notNull(),
  principalMinor: bigint('principal_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  interestMinor: bigint('interest_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  penaltyMinor: bigint('penalty_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  voucherId: uuid('voucher_id'),
  idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
  note: varchar('note', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
