import {
  boolean,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrRelation = pgTable('hr_relations', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  relationship: varchar('relationship', { length: 16 }).notNull(),
  phone: varchar('phone', { length: 32 }),
  dateOfBirth: date('date_of_birth', { mode: 'string' }),
  isEmergencyContact: boolean('is_emergency_contact').notNull().default(false),
  isDependent: boolean('is_dependent').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
