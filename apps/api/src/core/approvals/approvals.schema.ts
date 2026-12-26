import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { ApprovalStatus } from '@boilerplate/contracts';
import type { Condition, Step } from './domain/chain';

const time = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => time('created_at').notNull().defaultNow();

export const approvalDelegation = pgTable('approval_delegations', {
  id: uuid('id').primaryKey().defaultRandom(),
  fromUser: uuid('from_user').notNull(),
  toUser: uuid('to_user').notNull(),
  startsAt: time('starts_at').notNull(),
  endsAt: time('ends_at').notNull(),
  revokedAt: time('revoked_at'),
  createdAt: createdAt(),
});

export const approvalChain = pgTable('approval_chains', {
  id: uuid('id').primaryKey().defaultRandom(),
  subject: varchar('subject', { length: 64 }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  version: integer('version').notNull(),
  priority: integer('priority').notNull().default(0),
  conditions: jsonb('conditions').notNull().default([]).$type<Condition[]>(),
  steps: jsonb('steps').notNull().$type<Step[]>(),
  isActive: boolean('is_active').notNull().default(true),
  createdBy: uuid('created_by').notNull(),
  createdAt: createdAt(),
});

export const approvalRequest = pgTable('approval_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  subject: varchar('subject', { length: 64 }).notNull(),
  subjectId: uuid('subject_id').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  subjectEmployeeId: uuid('subject_employee_id'),
  subjectUserId: uuid('subject_user_id'),
  requestedBy: uuid('requested_by').notNull(),
  chainId: uuid('chain_id'),
  steps: jsonb('steps').notNull().$type<Step[]>(),
  currentStep: integer('current_step').notNull().default(0),
  overridePermission: varchar('override_permission', { length: 64 }),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('pending')
    .$type<ApprovalStatus>(),
  stepStartedAt: time('step_started_at').notNull().defaultNow(),
  createdAt: createdAt(),
});

export const approvalAssignee = pgTable(
  'approval_assignees',
  {
    requestId: uuid('request_id').notNull(),
    step: integer('step').notNull(),
    userId: uuid('user_id').notNull(),
    escalated: boolean('escalated').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.step, t.userId] })],
);

export const approvalAction = pgTable('approval_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  requestId: uuid('request_id').notNull(),
  step: integer('step').notNull(),
  action: varchar('action', { length: 16 })
    .notNull()
    .$type<'approve' | 'reject' | 'cancel' | 'remind' | 'escalate'>(),
  actorId: uuid('actor_id'),
  onBehalfOf: uuid('on_behalf_of'),
  note: varchar('note', { length: 500 }),
  createdAt: createdAt(),
});
