import {
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AttendanceRequestKind } from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const hrAttendanceRequest = pgTable('hr_attendance_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 })
    .notNull()
    .$type<AttendanceRequestKind>(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  minutes: integer('minutes'),
  inAt: time('in_at'),
  outAt: time('out_at'),
  shiftId: uuid('shift_id'),
  withEmployeeId: uuid('with_employee_id'),
  withShiftId: uuid('with_shift_id'),
  reason: varchar('reason', { length: 500 }).notNull(),
  status: varchar('status', { length: 12 })
    .notNull()
    .default('pending')
    .$type<'pending' | 'approved' | 'rejected' | 'cancelled'>(),
  createdAt: time('created_at').notNull().defaultNow(),
});
