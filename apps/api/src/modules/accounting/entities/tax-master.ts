import {
  boolean,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** HSN (goods) and SAC (services) classification codes. */
export const acHsnCode = pgTable('ac_hsn_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 3 }).notNull(),
  code: varchar('code', { length: 8 }).notNull(),
  description: varchar('description', { length: 500 }).notNull(),
  taxCodeId: uuid('tax_code_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Unit quantity codes on tax invoices. */
export const acUqc = pgTable('ac_uqc', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 8 }).notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
