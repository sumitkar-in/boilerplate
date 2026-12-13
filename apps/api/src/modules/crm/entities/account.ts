import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const crmAccount = pgTable('crm_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  industry: varchar('industry', { length: 128 }),
  website: varchar('website', { length: 255 }),
  phone: varchar('phone', { length: 32 }),
  email: varchar('email', { length: 320 }),
  notes: text('notes'),
  accountingPartyId: uuid('accounting_party_id'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
