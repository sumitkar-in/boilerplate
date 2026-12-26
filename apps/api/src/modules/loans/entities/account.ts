import {
  bigint,
  char,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const lnAccount = pgTable('ln_accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountNo: varchar('account_no', { length: 64 }).notNull(),
  productId: uuid('product_id').notNull(),
  partyRef: varchar('party_ref', { length: 255 }).notNull(),
  counterpartyType: varchar('counterparty_type', { length: 8 })
    .notNull()
    .default('other'),
  employeeId: uuid('employee_id'),
  branchId: uuid('branch_id'),
  principalMinor: bigint('principal_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  rateBp: integer('rate_bp').notNull(),
  penaltyBp: integer('penalty_bp'),
  termMonths: integer('term_months').notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  collateralRef: varchar('collateral_ref', { length: 255 }),
  status: varchar('status', { length: 8 }).notNull().default('draft'),
  approvalStatus: varchar('approval_status', { length: 8 }),
  outstandingMinor: bigint('outstanding_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  accruedMinor: bigint('accrued_minor', { mode: 'bigint' })
    .notNull()
    .default(0n),
  accruedThrough: date('accrued_through', { mode: 'string' }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
