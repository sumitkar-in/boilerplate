import type { HrExitKind } from '@boilerplate/contracts';
import {
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrExit = pgTable('hr_exits', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 }).$type<HrExitKind>().notNull(),
  reason: varchar('reason', { length: 500 }).notNull(),
  submittedOn: date('submitted_on', { mode: 'string' }).notNull(),
  lastWorkingDay: date('last_working_day', { mode: 'string' }).notNull(),
  noticeDays: integer('notice_days').notNull(),
  status: varchar('status', { length: 10 }).notNull().default('pending'),
  interview: text('interview'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrExitClearance = pgTable('hr_exit_clearances', {
  id: uuid('id').primaryKey().defaultRandom(),
  exitId: uuid('exit_id').notNull(),
  area: varchar('area', { length: 64 }).notNull(),
  note: varchar('note', { length: 500 }),
  clearedBy: uuid('cleared_by'),
  clearedAt: timestamp('cleared_at', { withTimezone: true }),
});
