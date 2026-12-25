import {
  date,
  integer,
  jsonb,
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

export const hrAttendancePersonLock = pgTable(
  'hr_attendance_person_locks',
  {
    employeeId: uuid('employee_id').notNull(),
    month: varchar('month', { length: 7 }).notNull(),
    upTo: date('up_to').notNull(),
    lockedBy: uuid('locked_by').notNull(),
    lockedAt: time('locked_at'),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.month] })],
);

export const hrAttendanceSummary = pgTable(
  'hr_attendance_summaries',
  {
    month: varchar('month', { length: 7 }).notNull(),
    employeeId: uuid('employee_id').notNull(),
    unpaidUnits: integer('unpaid_units').notNull(),
    overtimeMinutes: integer('overtime_minutes').notNull(),
    presentDays: integer('present_days').notNull(),
    otWorkingMinutes: integer('ot_working_minutes').notNull().default(0),
    otWeeklyOffMinutes: integer('ot_weekly_off_minutes').notNull().default(0),
    otHolidayMinutes: integer('ot_holiday_minutes').notNull().default(0),
    workedMinutes: integer('worked_minutes').notNull().default(0),
    paidDayUnits: integer('paid_day_units').notNull().default(0),
    regularMinutes: integer('regular_minutes').notNull().default(0),
    untrackedDays: integer('untracked_days').notNull().default(0),
    shiftDays: jsonb('shift_days')
      .$type<Record<string, number>>()
      .notNull()
      .default({}),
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
