import {
  bigint,
  char,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export type PaymentBatchStatus =
  'submitted' | 'approved' | 'exported' | 'paid' | 'cancelled';

export const acPaymentBatch = pgTable('ac_payment_batches', {
  id: uuid('id').primaryKey().defaultRandom(),
  plannedDate: date('planned_date', { mode: 'string' }).notNull(),
  moneyLedgerId: uuid('money_ledger_id').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  branchId: uuid('branch_id'),
  status: varchar('status', { length: 12 })
    .$type<PaymentBatchStatus>()
    .notNull()
    .default('submitted'),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  createdBy: uuid('created_by').notNull(),
  approvedBy: uuid('approved_by'),
  paidOn: date('paid_on', { mode: 'string' }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const acPaymentBatchLine = pgTable('ac_payment_batch_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  batchId: uuid('batch_id').notNull(),
  billId: uuid('bill_id').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  status: varchar('status', { length: 8 })
    .$type<'pending' | 'paid' | 'failed'>()
    .notNull()
    .default('pending'),
  voucherId: uuid('voucher_id'),
});
