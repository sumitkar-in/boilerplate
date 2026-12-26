import {
  bigint,
  char,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acItcAdjustment = pgTable('ac_itc_adjustments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taxLineId: uuid('tax_line_id').notNull(),
  kind: varchar('kind', { length: 8 })
    .$type<'reversal' | 'reclaim'>()
    .notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  reason: varchar('reason', { length: 200 }).notNull(),
  adjustmentDate: date('adjustment_date', { mode: 'string' }).notNull(),
  expenseLedgerId: uuid('expense_ledger_id').notNull(),
  draftId: uuid('draft_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  clientKey: varchar('client_key', { length: 128 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
