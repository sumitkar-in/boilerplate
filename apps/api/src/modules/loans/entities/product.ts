import {
  bigint,
  boolean,
  char,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const lnProduct = pgTable('ln_products', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: varchar('code', { length: 32 }).notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  kind: varchar('kind', { length: 24 }).notNull(),
  method: varchar('method', { length: 16 }).notNull().default('emi'),
  dayCount: varchar('day_count', { length: 8 }).notNull().default('30_360'),
  principalLedgerId: uuid('principal_ledger_id'),
  interestLedgerId: uuid('interest_ledger_id'),
  accruedLedgerId: uuid('accrued_ledger_id'),
  settlementLedgerId: uuid('settlement_ledger_id'),
  isActive: boolean('is_active').notNull().default(true),
  requiresApproval: boolean('requires_approval').notNull().default(false),
  maxPrincipalMinor: bigint('max_principal_minor', { mode: 'bigint' }),
  maxPrincipalCurrency: char('max_principal_currency', { length: 3 }),
  maxOpenPerEmployee: integer('max_open_per_employee'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
