import {
  date,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const hrShiftRotation = pgTable('hr_shift_rotations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  pattern: jsonb('pattern').notNull().$type<(string | null)[]>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const hrRosterDay = pgTable(
  'hr_roster_days',
  {
    employeeId: uuid('employee_id').notNull(),
    workDate: date('work_date', { mode: 'string' }).notNull(),
    shiftId: uuid('shift_id'),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.workDate] })],
);
