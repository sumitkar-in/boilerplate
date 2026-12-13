import {
  boolean,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const assetsCategory = pgTable('assets_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  method: varchar('method', { length: 3 }).notNull(),
  usefulLifeMonths: integer('useful_life_months'),
  salvageBp: integer('salvage_bp').notNull().default(0),
  rateBp: integer('rate_bp'),
  assetLedgerId: uuid('asset_ledger_id'),
  accumulatedLedgerId: uuid('accumulated_ledger_id'),
  expenseLedgerId: uuid('expense_ledger_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
