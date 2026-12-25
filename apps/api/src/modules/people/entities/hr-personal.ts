import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const hrPersonal = pgTable('hr_personal', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  dateOfBirth: date('date_of_birth', { mode: 'string' }),
  gender: varchar('gender', { length: 16 }),
  maritalStatus: varchar('marital_status', { length: 16 }),
  personalEmail: varchar('personal_email', { length: 320 }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
