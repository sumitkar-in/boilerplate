import {
  boolean,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Customer, vendor or both. `email`, `phone` and `taxId` are PII (see PARTY_PII_FIELDS): never logged or audited. */
export const acParty = pgTable('ac_parties', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 40 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  receivableLedgerId: uuid('receivable_ledger_id'),
  payableLedgerId: uuid('payable_ledger_id'),
  email: varchar('email', { length: 320 }),
  phone: varchar('phone', { length: 32 }),
  taxId: varchar('tax_id', { length: 64 }),
  crmAccountId: uuid('crm_account_id'),
  groupId: uuid('group_id'),
  profileType: varchar('profile_type', { length: 12 }).$type<
    'individual' | 'business'
  >(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
