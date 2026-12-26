import {
  bigint,
  char,
  date,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export type BudgetStatus = 'draft' | 'submitted' | 'approved' | 'superseded';

export const acBudget = pgTable('ac_budgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  fiscalYearStart: date('fiscal_year_start', { mode: 'string' }).notNull(),
  version: integer('version').notNull().default(1),
  status: varchar('status', { length: 12 })
    .$type<BudgetStatus>()
    .notNull()
    .default('draft'),
  alertPercent: integer('alert_percent').notNull().default(100),
  createdBy: uuid('created_by').notNull(),
  approvedBy: uuid('approved_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acBudgetLine = pgTable('ac_budget_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  budgetId: uuid('budget_id').notNull(),
  ledgerId: uuid('ledger_id').notNull(),
  costCentreId: uuid('cost_centre_id'),
  branchId: uuid('branch_id'),
  periodStart: date('period_start', { mode: 'string' }).notNull(),
  periodEnd: date('period_end', { mode: 'string' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  /** When the overspend of this line was mailed; once is enough. */
  alertedAt: timestamp('alerted_at', { withTimezone: true }),
});

/** Shares of a split, in basis points adding to 10000. */
export const acCostTemplate = pgTable('ac_cost_templates', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  shares: jsonb('shares')
    .$type<Array<{ costCentreId: string; bp: number }>>()
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
