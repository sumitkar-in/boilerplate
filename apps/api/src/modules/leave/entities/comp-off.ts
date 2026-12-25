import {
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrCompOff = pgTable('hr_comp_offs', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  workedOn: date('worked_on', { mode: 'string' }).notNull(),
  units: integer('units').notNull(),
  reason: varchar('reason', { length: 500 }),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('pending')
    .$type<'pending' | 'approved' | 'rejected'>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
