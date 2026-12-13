import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { crmAccount } from './account';
import { crmContact } from './contact';

export const crmLead = pgTable('crm_leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 320 }),
  phone: varchar('phone', { length: 32 }),
  company: varchar('company', { length: 255 }),
  source: varchar('source', { length: 128 }),
  status: varchar('status', { length: 16 }).notNull().default('new'),
  ownerId: uuid('owner_id'),
  convertedAccountId: uuid('converted_account_id').references(
    () => crmAccount.id,
    { onDelete: 'set null' },
  ),
  convertedContactId: uuid('converted_contact_id').references(
    () => crmContact.id,
    { onDelete: 'set null' },
  ),
  convertedAt: timestamp('converted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
