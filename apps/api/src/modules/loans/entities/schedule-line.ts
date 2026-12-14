import {
  bigint,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const lnScheduleLine = pgTable('ln_schedule_lines', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull(),
  seq: integer('seq').notNull(),
  dueDate: date('due_date', { mode: 'string' }).notNull(),
  principalMinor: bigint('principal_minor', { mode: 'bigint' }).notNull(),
  interestMinor: bigint('interest_minor', { mode: 'bigint' }).notNull(),
  balanceMinor: bigint('balance_minor', { mode: 'bigint' }).notNull(),
  paidPrincipalMinor: bigint('paid_principal_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  paidInterestMinor: bigint('paid_interest_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  penaltyAssessedMinor: bigint('penalty_assessed_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  penaltyPaidMinor: bigint('penalty_paid_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  penaltyThrough: date('penalty_through', { mode: 'string' }),
  supersededAt: timestamp('superseded_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
