import {
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const created = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const hrQualification = pgTable('hr_qualifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  qualification: varchar('qualification', { length: 128 }).notNull(),
  institution: varchar('institution', { length: 255 }).notNull(),
  completedYear: integer('completed_year'),
  grade: varchar('grade', { length: 32 }),
  createdAt: created(),
});

export const hrExperience = pgTable('hr_experience', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  employer: varchar('employer', { length: 255 }).notNull(),
  title: varchar('title', { length: 128 }).notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }),
  summary: varchar('summary', { length: 500 }),
  createdAt: created(),
});

export const hrNote = pgTable('hr_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  note: varchar('note', { length: 2000 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: created(),
});
