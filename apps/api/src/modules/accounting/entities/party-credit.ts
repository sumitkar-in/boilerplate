import {
  bigint,
  char,
  integer,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/** Credit terms of a party. The limit is minor units in `currency` (the base currency when it was set). */
export const acPartyCredit = pgTable('ac_party_credit', {
  partyId: uuid('party_id').primaryKey(),
  creditLimitMinor: bigint('credit_limit_minor', { mode: 'bigint' }),
  currency: char('currency', { length: 3 }),
  creditDays: integer('terms_days'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
