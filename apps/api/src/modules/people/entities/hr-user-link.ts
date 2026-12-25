import { pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Which login is which employee (ADR 0114). Only an administrator writes it. */
export const hrUserLink = pgTable('hr_user_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  userId: uuid('user_id').notNull(),
  linkedBy: uuid('linked_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
