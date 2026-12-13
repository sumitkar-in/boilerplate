import type {
  LockRequestKind,
  LockRequestStatus,
} from '@boilerplate/contracts';
import { date, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/** Append-only history of every change to the lock date (triggers reject UPDATE, DELETE and TRUNCATE). */
export const acPeriodLockLog = pgTable('ac_period_lock_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  previousLockedThrough: date('previous_locked_through', { mode: 'string' }),
  lockedThrough: date('locked_through', { mode: 'string' }),
  reason: varchar('reason', { length: 500 }).notNull().default(''),
  changedBy: uuid('changed_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** A locked date range (from and to inclusive). Never deleted: unlocking stamps the unlock columns once. */
export const acPeriodLock = pgTable('ac_period_locks', {
  id: uuid('id').primaryKey().defaultRandom(),
  fromDate: date('from_date', { mode: 'string' }).notNull(),
  toDate: date('to_date', { mode: 'string' }).notNull(),
  reason: varchar('reason', { length: 500 }).notNull().default(''),
  lockedBy: uuid('locked_by'),
  lockedAt: timestamp('locked_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  unlockedAt: timestamp('unlocked_at', { withTimezone: true }),
  unlockedBy: uuid('unlocked_by'),
  unlockReason: varchar('unlock_reason', { length: 500 }),
});

/** A lock change waiting for, or decided by, a second person (ADR 0093). Decided rows never change. */
export const acLockRequest = pgTable('ac_lock_change_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 32 }).$type<LockRequestKind>().notNull(),
  lockedThrough: date('locked_through', { mode: 'string' }),
  previousLockedThrough: date('previous_locked_through', { mode: 'string' }),
  fromDate: date('from_date', { mode: 'string' }),
  toDate: date('to_date', { mode: 'string' }),
  rangeId: uuid('range_id'),
  reason: varchar('reason', { length: 500 }).notNull().default(''),
  status: varchar('status', { length: 16 })
    .$type<LockRequestStatus>()
    .notNull()
    .default('pending'),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  decisionNote: varchar('decision_note', { length: 500 }),
});
