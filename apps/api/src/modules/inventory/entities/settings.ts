import {
  boolean,
  char,
  integer,
  jsonb,
  pgTable,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

export const ivSettings = pgTable('iv_settings', {
  id: boolean('id').primaryKey().default(true),
  categoryPrefix: varchar('category_prefix', { length: 16 })
    .notNull()
    .default('IG'),
  itemPrefix: varchar('item_prefix', { length: 16 }).notNull().default('IT'),
  codePadding: integer('code_padding').notNull().default(5),
  currency: char('currency', { length: 3 }),
  /** Lots expiring within this many days are "near expiry". */
  nearExpiryDays: integer('near_expiry_days').notNull().default(30),
  allowNegative: boolean('allow_negative').notNull().default(false),
  roundingMode: varchar('rounding_mode', { length: 16 })
    .notNull()
    .default('HALF_EVEN'),
  documentPrefixes: jsonb('document_prefixes')
    .$type<Record<string, string>>()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
