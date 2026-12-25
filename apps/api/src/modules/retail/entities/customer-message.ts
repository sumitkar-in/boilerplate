import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export type CustomerMessageKind = 'due' | 'overdue' | 'receipt';

export const retailCustomerMessage = pgTable('retail_customer_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 8 }).$type<CustomerMessageKind>().notNull(),
  ref: varchar('ref', { length: 80 }).notNull(),
  partyId: uuid('party_id').notNull(),
  sentOn: date('sent_on', { mode: 'string' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
