import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const hrAddress = pgTable('hr_addresses', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  line1: varchar('line1', { length: 255 }).notNull(),
  line2: varchar('line2', { length: 255 }),
  city: varchar('city', { length: 128 }).notNull(),
  state: varchar('state', { length: 128 }),
  postalCode: varchar('postal_code', { length: 16 }),
  country: varchar('country', { length: 64 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
