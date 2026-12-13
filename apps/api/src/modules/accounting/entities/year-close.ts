import {
  date,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acYearClose = pgTable('ac_year_closes', {
  id: uuid('id').primaryKey().defaultRandom(),
  yearStart: date('year_start', { mode: 'string' }).notNull(),
  yearEnd: date('year_end', { mode: 'string' }).notNull(),
  status: varchar('status', { length: 12 }).notNull().default('pending'),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  reopenedBy: uuid('reopened_by'),
  reopenedAt: timestamp('reopened_at', { withTimezone: true }),
  reopenReason: varchar('reopen_reason', { length: 500 }),
});

export const acYearCloseVoucher = pgTable(
  'ac_year_close_vouchers',
  {
    closeId: uuid('close_id').notNull(),
    voucherId: uuid('voucher_id').notNull(),
    reversalVoucherId: uuid('reversal_voucher_id'),
  },
  (t) => [primaryKey({ columns: [t.closeId, t.voucherId] })],
);
