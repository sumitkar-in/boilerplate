import {
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { LeaveAccrualKind } from '@boilerplate/contracts';

export const hrLeavePolicy = pgTable('hr_leave_policies', {
  id: uuid('id').primaryKey().defaultRandom(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  accrual: varchar('accrual', { length: 8 })
    .notNull()
    .$type<LeaveAccrualKind>(),
  annualUnits: integer('annual_units').notNull(),
  roundingUnits: integer('rounding_units').notNull().default(500),
  carryForwardMaxUnits: integer('carry_forward_max_units').notNull().default(0),
  carryForwardExpiryMonths: integer('carry_forward_expiry_months'),
  encashMaxUnits: integer('encash_max_units').notNull().default(0),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
