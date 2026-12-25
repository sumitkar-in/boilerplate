import {
  bigint,
  char,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const money = (name: string) => bigint(name, { mode: 'bigint' });

export const prPerquisite = pgTable('pr_perquisites', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  month: varchar('month', { length: 7 }).notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  description: varchar('description', { length: 200 }),
  valueMinor: money('value_minor').notNull(),
  recoveredMinor: money('recovered_minor').notNull().default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
