import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './core-schema';

// Baseline tables applied to every tenant schema (tenant_<slug>).
// Keep in sync with drizzle/tenant/0001_baseline.sql.
// See: docs/multi-tenant-modular-boilerplate-architecture.md §8

export const tenantSettings = pgTable('tenant_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: varchar('key', { length: 128 }).notNull().unique(),
  value: jsonb('value'),
  updatedBy: uuid('updated_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const tenantTags = pgTable('tenant_tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 64 }).notNull().unique(),
  color: varchar('color', { length: 32 }).notNull().default('#3b82f6'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const tenantAttachments = pgTable('tenant_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  fileType: varchar('file_type', { length: 128 }).notNull(),
  fileSize: integer('file_size').notNull(),
  storageKey: varchar('storage_key', { length: 512 }).notNull(),
  uploadedBy: uuid('uploaded_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// core/events: transactional outbox + inbox. Keep in sync with
// drizzle/tenant/0002_events_and_numbering.sql.
export const eventOutbox = pgTable('event_outbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventType: varchar('event_type', { length: 128 }).notNull(),
  eventVersion: integer('event_version').notNull().default(1),
  payload: jsonb('payload').notNull(),
  actorId: uuid('actor_id'),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  lastError: varchar('last_error', { length: 500 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  dispatchedAt: timestamp('dispatched_at', { withTimezone: true }),
});

export const eventInbox = pgTable(
  'event_inbox',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => eventOutbox.id, { onDelete: 'cascade' }),
    handler: varchar('handler', { length: 128 }).notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.handler] })],
);

// core/numbering: gapless series per document type and period.
export const numberSeries = pgTable(
  'number_series',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    seriesKey: varchar('series_key', { length: 64 }).notNull(),
    periodKey: varchar('period_key', { length: 16 }).notNull().default(''),
    lastNumber: bigint('last_number', { mode: 'bigint' }).notNull().default(0n),
    prefix: varchar('prefix', { length: 32 }).notNull().default(''),
    padding: integer('padding').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [unique().on(t.seriesKey, t.periodKey)],
);

// core/org: branches (ADR 0089). Referenced by id only; no foreign keys from other tables.
// Keep in sync with drizzle/tenant/0003_branches.sql and 0007_branch_contact.sql.
// core/org: further companies run inside the tenant. Keep in sync with drizzle/tenant/0009_legal_entities.sql.
export const legalEntities = pgTable(
  'legal_entities',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 32 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    gstin: varchar('gstin', { length: 15 }),
    panNumber: varchar('pan_number', { length: 10 }),
    jurisdictionCode: varchar('jurisdiction_code', { length: 32 }),
    address: text('address'),
    city: varchar('city', { length: 120 }),
    pinCode: varchar('pin_code', { length: 16 }),
    phone: varchar('phone', { length: 32 }),
    email: varchar('email', { length: 255 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_legal_entities_code_lower').on(sql`lower(${t.code})`),
  ],
);

export const branches = pgTable(
  'branches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: varchar('code', { length: 32 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    address: text('address'),
    /** Null: the main company. */
    entityId: uuid('entity_id').references(() => legalEntities.id, {
      onDelete: 'restrict',
    }),
    branchType: varchar('branch_type', { length: 16 })
      .notNull()
      .default('branch'),
    city: varchar('city', { length: 120 }),
    state: varchar('state', { length: 120 }),
    pinCode: varchar('pin_code', { length: 16 }),
    phone: varchar('phone', { length: 32 }),
    email: varchar('email', { length: 255 }),
    managerName: varchar('manager_name', { length: 255 }),
    taxRegistrationRef: varchar('tax_registration_ref', { length: 64 }),
    /** Where the branch is registered for tax; the codes are checked by the module that owns tax. */
    jurisdictionCode: varchar('jurisdiction_code', { length: 32 }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex('uq_branches_code_lower').on(sql`lower(${t.code})`)],
);

// core/org: which branches a user is limited to (ADR 0092). No rows means unrestricted.
// Keep in sync with drizzle/tenant/0004_user_branches.sql.
export const orgUserBranches = pgTable(
  'org_user_branches',
  {
    userId: uuid('user_id').notNull(),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.branchId] }),
    index('idx_org_user_branches_branch').on(t.branchId),
  ],
);

// core/org: the company behind the tenant (one row). Keep in sync with drizzle/tenant/0008_company_profile.sql.
export const companyProfile = pgTable('company_profile', {
  id: boolean('id').primaryKey().default(true),
  companyCode: varchar('company_code', { length: 32 }),
  companyType: varchar('company_type', { length: 20 }),
  booksType: varchar('books_type', { length: 24 })
    .notNull()
    .default('accounts_with_inventory'),
  formationDate: date('formation_date', { mode: 'string' }),
  isActive: boolean('is_active').notNull().default(true),
  branchAccounting: boolean('branch_accounting').notNull().default(false),
  address: text('address'),
  city: varchar('city', { length: 120 }),
  gstStateCode: varchar('gst_state_code', { length: 2 }),
  pinCode: varchar('pin_code', { length: 6 }),
  phone: varchar('phone', { length: 32 }),
  email: varchar('email', { length: 255 }),
  panNumber: varchar('pan_number', { length: 10 }),
  cinApplicable: boolean('cin_applicable').notNull().default(false),
  cinNumber: varchar('cin_number', { length: 21 }),
  tdsApplicable: boolean('tds_applicable').notNull().default(false),
  tdsNumber: varchar('tds_number', { length: 10 }),
  udyamRegistered: boolean('udyam_registered').notNull().default(false),
  udyamNumber: varchar('udyam_number', { length: 24 }),
  startupIndiaRegistered: boolean('startup_india_registered')
    .notNull()
    .default(false),
  startupIndiaNumber: varchar('startup_india_number', { length: 32 }),
  gstRegistered: boolean('gst_registered').notNull().default(false),
  gstNumber: varchar('gst_number', { length: 15 }),
  gstRegistrationDate: date('gst_registration_date', { mode: 'string' }),
  updatedBy: uuid('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
