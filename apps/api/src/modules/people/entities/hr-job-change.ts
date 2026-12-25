import {
  date,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export type JobPlacement = {
  departmentId?: string;
  managerId?: string;
  branchId?: string;
  designationId?: string;
  gradeId?: string;
  jobRoleId?: string;
  businessUnitId?: string;
  costCentreId?: string;
};

export const hrJobChange = pgTable('hr_job_changes', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 12 }).notNull(),
  effectiveDate: date('effective_date', { mode: 'string' }).notNull(),
  reason: varchar('reason', { length: 500 }),
  changes: jsonb('changes').$type<JobPlacement>().notNull(),
  status: varchar('status', { length: 12 }).notNull().default('pending'),
  appliedAt: timestamp('applied_at', { withTimezone: true }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrSuspension = pgTable('hr_suspensions', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }),
  reason: varchar('reason', { length: 500 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
