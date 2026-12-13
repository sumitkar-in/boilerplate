import {
  boolean,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acSeries = pgTable('ac_series', {
  id: uuid('id').primaryKey().defaultRandom(),
  voucherTypeId: uuid('voucher_type_id').notNull(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  prefixTemplate: varchar('prefix_template', { length: 32 })
    .notNull()
    .default(''),
  padding: integer('padding').notNull().default(5),
  resetPolicy: varchar('reset_policy', { length: 16 })
    .notNull()
    .default('fiscal-year'),
  fiscalYearStartMonth: integer('fiscal_year_start_month').notNull().default(4),
  isDefault: boolean('is_default').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
