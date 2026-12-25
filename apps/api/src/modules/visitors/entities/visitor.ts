import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import type { VisitorStatus } from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const visitor = pgTable('visitors', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 320 }),
  phone: varchar('phone', { length: 32 }).notNull(),
  company: varchar('company', { length: 255 }),
  purpose: varchar('purpose', { length: 255 }),
  // Soft reference to the employees module; host_name keeps the name as it was at the time.
  hostEmployeeId: uuid('host_employee_id'),
  hostName: varchar('host_name', { length: 255 }),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('expected')
    .$type<VisitorStatus>(),
  expectedAt: time('expected_at'),
  entryTime: time('entry_time'),
  exitTime: time('exit_time'),
  badgeNumber: varchar('badge_number', { length: 32 }),
  vehicleNumber: varchar('vehicle_number', { length: 32 }),
  notes: varchar('notes', { length: 1000 }),
  createdAt: time('created_at').notNull().defaultNow(),
  updatedAt: time('updated_at').notNull().defaultNow(),
});
