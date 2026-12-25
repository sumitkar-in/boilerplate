import {
  boolean,
  numeric,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
  doublePrecision,
} from 'drizzle-orm/pg-core';

/** Degrees to six places, about ten centimetres. */
const degrees = (name: string) =>
  numeric(name, { precision: 9, scale: 6, mode: 'number' });
const time = (name: string) => timestamp(name, { withTimezone: true });

export const hrGeofence = pgTable('hr_geofences', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  latitude: degrees('latitude').notNull(),
  longitude: degrees('longitude').notNull(),
  radiusMetres: integer('radius_metres').notNull(),
  isActive: boolean('is_active').notNull().default(true),
});

export const hrPunchLocation = pgTable('hr_punch_locations', {
  punchId: uuid('punch_id').primaryKey(),
  latitude: degrees('latitude').notNull(),
  longitude: degrees('longitude').notNull(),
  geofenceId: uuid('geofence_id'),
  createdAt: time('created_at').notNull().defaultNow(),
});

export const hrLocationConsent = pgTable('hr_location_consents', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  givenAt: time('given_at').notNull().defaultNow(),
  withdrawnAt: time('withdrawn_at'),
});

export const hrFieldCheckin = pgTable('hr_field_checkins', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  checkedAt: timestamp('checked_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  note: varchar('note', { length: 255 }),
});
