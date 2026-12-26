import {
  boolean,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AttendanceDeviceKind } from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const hrDevice = pgTable('hr_attendance_devices', {
  id: uuid('id').primaryKey().defaultRandom(),
  serial: varchar('serial', { length: 40 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  kind: varchar('kind', { length: 12 }).notNull().$type<AttendanceDeviceKind>(),
  branchId: uuid('branch_id'),
  timeZone: varchar('time_zone', { length: 64 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  lastSeenAt: time('last_seen_at'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const hrDeviceEnrolment = pgTable('hr_device_enrolments', {
  id: uuid('id').primaryKey().defaultRandom(),
  deviceId: uuid('device_id'),
  deviceUser: varchar('device_user', { length: 40 }).notNull(),
  employeeId: uuid('employee_id'),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  consentedOn: date('consented_on', { mode: 'string' }),
  createdBy: uuid('created_by'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const hrDeviceRead = pgTable('hr_device_reads', {
  id: uuid('id').primaryKey().defaultRandom(),
  deviceId: uuid('device_id').notNull(),
  deviceUser: varchar('device_user', { length: 40 }).notNull(),
  punchedAt: time('punched_at').notNull(),
  localDate: date('local_date', { mode: 'string' }).notNull(),
  externalId: varchar('external_id', { length: 120 }).notNull(),
  appliedAt: time('applied_at'),
  createdAt: time('created_at').notNull().defaultNow(),
});
