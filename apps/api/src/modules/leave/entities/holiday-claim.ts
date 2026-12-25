import {
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrHolidayClaim = pgTable('hr_holiday_claims', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  holidayId: uuid('holiday_id').notNull(),
  holidayDate: date('holiday_date', { mode: 'string' }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  leaveYear: integer('leave_year').notNull(),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('pending')
    .$type<'pending' | 'approved' | 'rejected' | 'withdrawn'>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
