import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/** Where goods are sent. address, city and postalCode are PII. */
export const acPartyAddress = pgTable('ac_party_addresses', {
  id: uuid('id').primaryKey().defaultRandom(),
  partyId: uuid('party_id').notNull(),
  label: varchar('label', { length: 60 }).notNull(),
  address: varchar('address', { length: 2000 }).notNull(),
  city: varchar('city', { length: 100 }),
  postalCode: varchar('postal_code', { length: 16 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acPartyGroup = pgTable('ac_party_groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 80 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
