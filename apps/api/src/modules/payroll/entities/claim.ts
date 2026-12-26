import {
  bigint,
  boolean,
  char,
  date,
  integer,
  numeric,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const prClaimCategory = pgTable('pr_claim_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  expenseLedgerId: uuid('expense_ledger_id').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  maxClaimMinor: bigint('max_claim_minor', { mode: 'bigint' }),
  monthlyLimitMinor: bigint('monthly_limit_minor', { mode: 'bigint' }),
  limitCurrency: char('limit_currency', { length: 3 }),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const prClaim = pgTable('pr_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  categoryId: uuid('category_id'),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  reason: varchar('reason', { length: 500 }).notNull(),
  instalments: integer('instalments').notNull().default(1),
  claimMonth: char('claim_month', { length: 7 }),
  documentId: uuid('document_id'),
  status: varchar('status', { length: 10 }).notNull().default('pending'),
  voucherId: uuid('voucher_id'),
  paidBy: uuid('paid_by'),
  paidAt: time('paid_at'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const prCommissionItem = pgTable('pr_commission_items', {
  ref: varchar('ref', { length: 80 }).primaryKey(),
  employeeId: uuid('employee_id').notNull(),
  batchId: uuid('batch_id').notNull(),
  baseMinor: bigint('base_minor', { mode: 'bigint' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const prWeeklyPay = pgTable('pr_weekly_pay', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  weekStart: date('week_start', { mode: 'string' }).notNull(),
  month: char('month', { length: 7 }).notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  days: numeric('days', { precision: 6, scale: 2 }).notNull(),
  earnedMinor: bigint('earned_minor', { mode: 'bigint' }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  status: varchar('status', { length: 8 }).notNull().default('prepared'),
  preparedBy: uuid('prepared_by'),
  paidBy: uuid('paid_by'),
  paidAt: time('paid_at'),
  voucherId: uuid('voucher_id'),
  paymentBatchId: uuid('payment_batch_id'),
  paidLedgerId: uuid('paid_ledger_id'),
  reversedBy: uuid('reversed_by'),
  reversedAt: timestamp('reversed_at', { withTimezone: true }),
  reversalVoucherId: uuid('reversal_voucher_id'),
  reversalReason: varchar('reversal_reason', { length: 500 }),
  createdAt: time('created_at').notNull().defaultNow(),
});
