import {
  integer,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const time = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const hrAttendancePeriod = pgTable('hr_attendance_periods', {
  month: varchar('month', { length: 7 }).primaryKey(),
  lockedBy: uuid('locked_by').notNull(),
  lockedAt: time('locked_at'),
});

export const hrAttendanceSummary = pgTable(
  'hr_attendance_summaries',
  {
    month: varchar('month', { length: 7 }).notNull(),
    employeeId: uuid('employee_id').notNull(),
    unpaidUnits: integer('unpaid_units').notNull(),
    overtimeMinutes: integer('overtime_minutes').notNull(),
    presentDays: integer('present_days').notNull(),
  },
  (t) => [primaryKey({ columns: [t.month, t.employeeId] })],
);

export const hrAttendancePeriodLog = pgTable('hr_attendance_period_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  month: varchar('month', { length: 7 }).notNull(),
  action: varchar('action', { length: 8 }).notNull().$type<'lock' | 'reopen'>(),
  reason: varchar('reason', { length: 500 }),
  actorId: uuid('actor_id').notNull(),
  createdAt: time('created_at'),
});
