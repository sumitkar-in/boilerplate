import {
  boolean,
  char,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrSettings = pgTable('hr_settings', {
  id: boolean('id').primaryKey().default(true),
  codePrefix: varchar('code_prefix', { length: 16 }).notNull().default('EMP-'),
  codePadding: integer('code_padding').notNull().default(4),
  // 0 turns probation off for new profiles.
  probationMonths: integer('probation_months').notNull().default(6),
  // Largest single employee document; uploads are never accepted above the 10 MB transport limit.
  documentMaxMb: integer('document_max_mb').notNull().default(5),
  noticeDays: integer('notice_days').notNull().default(30),
  exitClearanceAreas: jsonb('exit_clearance_areas')
    .$type<string[]>()
    .notNull()
    .default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrProfile = pgTable('hr_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  employeeCode: varchar('employee_code', { length: 32 }).notNull(),
  type: varchar('type', { length: 16 }).notNull().default('permanent'),
  workTime: varchar('work_time', { length: 12 }).notNull().default('full_time'),
  designation: varchar('designation', { length: 255 }),
  designationId: uuid('designation_id'),
  gradeId: uuid('grade_id'),
  jobRoleId: uuid('job_role_id'),
  businessUnitId: uuid('business_unit_id'),
  costCentreId: uuid('cost_centre_id'),
  branchId: uuid('branch_id'),
  joiningDate: date('joining_date', { mode: 'string' }).notNull(),
  probationEndDate: date('probation_end_date', { mode: 'string' }),
  confirmationDate: date('confirmation_date', { mode: 'string' }),
  leavingDate: date('leaving_date', { mode: 'string' }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrIdentifier = pgTable('hr_identifiers', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  // Sealed by PiiService; rows written before encryption are plain until re-sealed.
  value: text('value').notNull(),
  valueHash: char('value_hash', { length: 64 }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrEmploymentHistory = pgTable('hr_employment_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  event: varchar('event', { length: 12 }).notNull(),
  changes:
    jsonb('changes').$type<Record<string, { from: unknown; to: unknown }>>(),
  eventDate: date('event_date', { mode: 'string' }).notNull(),
  linkedEmployeeId: uuid('linked_employee_id'),
  remarks: varchar('remarks', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrPayrollStatus = pgTable('hr_payroll_status', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  status: varchar('status', { length: 12 }).notNull(),
  effectiveMonth: char('effective_month', { length: 7 }).notNull(),
  remarks: varchar('remarks', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrRule = pgTable('hr_rules', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 16 }).notNull(),
  key: varchar('key', { length: 64 }).notNull(),
  value: jsonb('value').notNull(),
  effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
  verified: boolean('verified').notNull().default(false),
  source: varchar('source', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrStint = pgTable('hr_stints', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  joinedOn: date('joined_on', { mode: 'string' }).notNull(),
  leftOn: date('left_on', { mode: 'string' }),
  leaveReason: varchar('leave_reason', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
