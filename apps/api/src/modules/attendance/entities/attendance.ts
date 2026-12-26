import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { AttendanceStatus, PunchSource } from '@boilerplate/contracts';

const time = (name: string) => timestamp(name, { withTimezone: true });

export const hrAttendanceSettings = pgTable('hr_attendance_settings', {
  id: boolean('id').primaryKey().default(true),
  trackingFrom: date('tracking_from', { mode: 'string' }),
  windowBeforeMinutes: integer('window_before_minutes').notNull().default(240),
  windowAfterMinutes: integer('window_after_minutes').notNull().default(360),
  duplicateSeconds: integer('duplicate_seconds').notNull().default(60),
  allowedIps: jsonb('allowed_ips').notNull().default([]).$type<string[]>(),
  locationCapture: boolean('location_capture').notNull().default(false),
  geofenceRequired: boolean('geofence_required').notNull().default(false),
  locationRetentionDays: integer('location_retention_days')
    .notNull()
    .default(90),
  codeSeconds: integer('code_seconds').notNull().default(60),
  codeSecret: varchar('code_secret', { length: 64 }),
  shortageAlertEmails: jsonb('shortage_alert_emails')
    .notNull()
    .default([])
    .$type<string[]>(),
  shortageAlertDays: integer('shortage_alert_days').notNull().default(2),
  deviceCapture: boolean('device_capture').notNull().default(false),
  duplicatePunchSeconds: integer('duplicate_punch_seconds')
    .notNull()
    .default(60),
  updatedAt: time('updated_at').notNull().defaultNow(),
});

export const hrPunch = pgTable('hr_punches', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  punchedAt: time('punched_at').notNull(),
  source: varchar('source', { length: 12 }).notNull().$type<PunchSource>(),
  externalId: varchar('external_id', { length: 120 }),
  note: varchar('note', { length: 500 }),
  createdBy: uuid('created_by'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const hrAttendanceDay = pgTable(
  'hr_attendance_days',
  {
    employeeId: uuid('employee_id').notNull(),
    workDate: date('work_date', { mode: 'string' }).notNull(),
    shiftId: uuid('shift_id'),
    status: varchar('status', { length: 16 })
      .notNull()
      .$type<AttendanceStatus>(),
    firstIn: time('first_in'),
    lastOut: time('last_out'),
    workedMinutes: integer('worked_minutes').notNull().default(0),
    breakMinutes: integer('break_minutes').notNull().default(0),
    lateMinutes: integer('late_minutes').notNull().default(0),
    earlyMinutes: integer('early_minutes').notNull().default(0),
    overtimeMinutes: integer('overtime_minutes').notNull().default(0),
    leaveUnits: integer('leave_units').notNull().default(0),
    absentUnits: integer('absent_units').notNull().default(0),
    computedAt: time('computed_at').notNull().defaultNow(),
    duty: varchar('duty', { length: 16 }),
    unpaidLeaveUnits: integer('unpaid_leave_units').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.workDate] })],
);

export const hrShortageAlert = pgTable(
  'hr_shortage_alerts',
  {
    shiftId: uuid('shift_id').notNull(),
    workDate: date('work_date', { mode: 'string' }).notNull(),
    sentAt: time('sent_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.shiftId, t.workDate] })],
);
