import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { crmAccount } from './account';

export const crmContact = pgTable('crm_contacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 320 }),
  phone: varchar('phone', { length: 32 }),
  title: varchar('title', { length: 128 }),
  accountId: uuid('account_id').references(() => crmAccount.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
