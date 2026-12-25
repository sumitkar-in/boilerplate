import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type {
  LeaveEntryKind,
  LeaveRequestStatus,
} from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').notNull().defaultNow();

export const leaveSettings = pgTable('hr_leave_settings', {
  id: boolean('id').primaryKey().default(true),
  // Weekdays off, 0 = Sunday.
  weeklyOff: jsonb('weekly_off').notNull().default([0]).$type<number[]>(),
  yearStartMonth: integer('year_start_month').notNull().default(4),
  // Length of a working day, for leave taken in hours.
  dayMinutes: integer('day_minutes').notNull().default(480),
  optionalHolidayQuota: integer('optional_holiday_quota').notNull().default(2),
  updatedAt: time('updated_at').notNull().defaultNow(),
});

export const leaveHoliday = pgTable('hr_holidays', {
  id: uuid('id').primaryKey().defaultRandom(),
  holidayDate: date('holiday_date', { mode: 'string' }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  // No branch means every branch.
  branchId: uuid('branch_id'),
  // An optional (restricted) holiday is still a working day unless taken as leave.
  isOptional: boolean('is_optional').notNull().default(false),
  createdAt: createdAt(),
});

export const leaveType = pgTable('hr_leave_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 128 }).notNull(),
  isPaid: boolean('is_paid').notNull().default(true),
  allowNegative: boolean('allow_negative').notNull().default(false),
  // The "sandwich" rule: weekly offs and holidays inside the range are counted.
  countNonWorking: boolean('count_non_working').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  allowHours: boolean('allow_hours').notNull().default(false),
  // The type that worked weekly offs and holidays are credited to.
  isCompOff: boolean('is_comp_off').notNull().default(false),
  createdAt: createdAt(),
});

export const leaveRequest = pgTable('hr_leave_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  units: integer('units').notNull(),
  leaveYear: integer('leave_year').notNull(),
  reason: varchar('reason', { length: 500 }),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('pending')
    .$type<LeaveRequestStatus>(),
  decidedBy: uuid('decided_by'),
  decidedAt: time('decided_at'),
  decisionNote: varchar('decision_note', { length: 500 }),
  createdAt: createdAt(),
});

export const leaveEntry = pgTable('hr_leave_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  leaveYear: integer('leave_year').notNull(),
  units: integer('units').notNull(),
  kind: varchar('kind', { length: 16 }).notNull().$type<LeaveEntryKind>(),
  periodKey: varchar('period_key', { length: 16 }),
  requestId: uuid('request_id'),
  note: varchar('note', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: createdAt(),
});
