import {
  boolean,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const created = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const hrTeam = pgTable('hr_teams', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 128 }).notNull(),
  leadEmployeeId: uuid('lead_employee_id'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: created(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrTeamMember = pgTable('hr_team_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  teamId: uuid('team_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }),
  createdAt: created(),
});
