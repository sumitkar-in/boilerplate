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
import type { ShiftTarget } from '@boilerplate/contracts';
import type { Segment } from '../domain/shift';

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const hrShift = pgTable('hr_shifts', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  segments: jsonb('segments').notNull().$type<Segment[]>(),
  breakMinutes: integer('break_minutes').notNull().default(0),
  graceInMinutes: integer('grace_in_minutes').notNull().default(0),
  graceOutMinutes: integer('grace_out_minutes').notNull().default(0),
  fullDayMinutes: integer('full_day_minutes').notNull(),
  halfDayMinutes: integer('half_day_minutes').notNull(),
  overtimeAfterMinutes: integer('overtime_after_minutes'),
  isFlexible: boolean('is_flexible').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  // Fewer people than this on a date is a shortage.
  minStaff: integer('min_staff').notNull().default(0),
  createdAt: createdAt(),
});

export const hrShiftAssignment = pgTable('hr_shift_assignments', {
  id: uuid('id').primaryKey().defaultRandom(),
  shiftId: uuid('shift_id').notNull(),
  targetType: varchar('target_type', { length: 12 })
    .notNull()
    .$type<ShiftTarget>(),
  targetId: uuid('target_id'),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }),
  createdBy: uuid('created_by').notNull(),
  createdAt: createdAt(),
});
