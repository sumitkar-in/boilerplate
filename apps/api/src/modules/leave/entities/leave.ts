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
import type { LeaveRequestStatus } from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').notNull().defaultNow();

export const leaveSettings = pgTable('leave_settings', {
  id: boolean('id').primaryKey().default(true),
  // Weekdays off, 0 = Sunday.
  weeklyOff: jsonb('weekly_off').notNull().default([0]).$type<number[]>(),
  yearStartMonth: integer('year_start_month').notNull().default(4),
  updatedAt: time('updated_at').notNull().defaultNow(),
});

export const leaveHoliday = pgTable('leave_holidays', {
  id: uuid('id').primaryKey().defaultRandom(),
  holidayDate: date('holiday_date', { mode: 'string' }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  // An optional (restricted) holiday is still a working day unless taken as leave.
  isOptional: boolean('is_optional').notNull().default(false),
  createdAt: createdAt(),
});

export const leaveType = pgTable('leave_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 128 }).notNull(),
  isPaid: boolean('is_paid').notNull().default(true),
  allowNegative: boolean('allow_negative').notNull().default(false),
  // The "sandwich" rule: weekly offs and holidays inside the range are counted.
  countNonWorking: boolean('count_non_working').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const leaveRequest = pgTable('leave_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  halfDays: integer('half_days').notNull(),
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

export const leaveEntry = pgTable('leave_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  leaveTypeId: uuid('leave_type_id').notNull(),
  leaveYear: integer('leave_year').notNull(),
  halfDays: integer('half_days').notNull(),
  kind: varchar('kind', { length: 16 })
    .notNull()
    .$type<'allocation' | 'taken' | 'reversal'>(),
  requestId: uuid('request_id'),
  note: varchar('note', { length: 500 }),
  createdBy: uuid('created_by').notNull(),
  createdAt: createdAt(),
});
