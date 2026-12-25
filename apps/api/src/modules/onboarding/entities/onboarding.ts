import {
  boolean,
  date,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type {
  OnboardingAssignee,
  OnboardingJourneyStatus,
  OnboardingLetterKind,
  OnboardingLetterStatus,
  OnboardingPolicyKind,
  OnboardingPolicyStatus,
  OnboardingReviewDecision,
  OnboardingTaskKind,
  OnboardingTaskStatus,
} from '@boilerplate/contracts';

const id = () => uuid('id').primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const word = <T extends string>(name: string) =>
  varchar(name, { length: 16 }).$type<T>();

export const onbTemplate = pgTable('onb_templates', {
  id: id(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull().default(''),
  createdAt: at('created_at').notNull().defaultNow(),
});

const step = () => ({
  id: id(),
  title: varchar('title', { length: 255 }).notNull(),
  kind: word<OnboardingTaskKind>('kind').notNull(),
  assignedTo: word<OnboardingAssignee>('assigned_to').notNull(),
  isRequired: boolean('is_required').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const onbTemplateTask = pgTable('onb_template_tasks', {
  ...step(),
  templateId: uuid('template_id').notNull(),
  dueDays: integer('due_days').notNull().default(0),
});

export const onbJourney = pgTable('onb_journeys', {
  id: id(),
  employeeId: uuid('employee_id').notNull(),
  templateId: uuid('template_id'),
  joiningDate: date('joining_date', { mode: 'string' }).notNull(),
  status: word<OnboardingJourneyStatus>('status').notNull().default('active'),
  startedBy: uuid('started_by').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
  completedAt: at('completed_at'),
});

export const onbTask = pgTable('onb_tasks', {
  ...step(),
  journeyId: uuid('journey_id').notNull(),
  assigneeUserId: uuid('assignee_user_id'),
  dueOn: date('due_on', { mode: 'string' }).notNull(),
  startsAt: at('starts_at'),
  status: word<OnboardingTaskStatus>('status').notNull().default('pending'),
  completedAt: at('completed_at'),
  completedBy: uuid('completed_by'),
});

export const onbLetterTemplate = pgTable('onb_letter_templates', {
  id: id(),
  kind: word<OnboardingLetterKind>('kind').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  body: text('body').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const onbLetter = pgTable('onb_letters', {
  id: id(),
  employeeId: uuid('employee_id').notNull(),
  kind: word<OnboardingLetterKind>('kind').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body').notNull(),
  status: word<OnboardingLetterStatus>('status').notNull().default('issued'),
  issuedBy: uuid('issued_by').notNull(),
  issuedAt: at('issued_at').notNull().defaultNow(),
  acceptedName: varchar('accepted_name', { length: 255 }),
  acceptedAt: at('accepted_at'),
  acceptedIp: varchar('accepted_ip', { length: 64 }),
});

export const onbPolicy = pgTable('onb_policies', {
  id: id(),
  kind: word<OnboardingPolicyKind>('kind').notNull(),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body').notNull(),
  version: integer('version').notNull().default(1),
  policyKey: uuid('policy_key').notNull().defaultRandom(),
  status: word<OnboardingPolicyStatus>('status').notNull().default('draft'),
  publishedAt: at('published_at'),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const onbAcknowledgement = pgTable('onb_acknowledgements', {
  id: id(),
  policyId: uuid('policy_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  acceptedName: varchar('accepted_name', { length: 255 }).notNull(),
  acceptedAt: at('accepted_at').notNull().defaultNow(),
  acceptedIp: varchar('accepted_ip', { length: 64 }),
});

export const onbAssetReceipt = pgTable('onb_asset_receipts', {
  id: id(),
  assetId: uuid('asset_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  acceptedName: varchar('accepted_name', { length: 255 }).notNull(),
  acceptedAt: at('accepted_at').notNull().defaultNow(),
});

export const onbDocumentReview = pgTable('onb_document_reviews', {
  id: id(),
  documentId: uuid('document_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  decision: word<OnboardingReviewDecision>('decision').notNull(),
  reason: varchar('reason', { length: 500 }).notNull().default(''),
  reviewedBy: uuid('reviewed_by').notNull(),
  reviewedAt: at('reviewed_at').notNull().defaultNow(),
});

export const onbIdentifierRequest = pgTable('onb_identifier_requests', {
  id: id(),
  employeeId: uuid('employee_id').notNull(),
  kind: varchar('kind', { length: 32 }).notNull(),
  value: text('value').notNull(),
  masked: varchar('masked', { length: 64 }).notNull(),
  reason: varchar('reason', { length: 500 }).notNull().default(''),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: at('requested_at').notNull().defaultNow(),
  decidedBy: uuid('decided_by'),
  decidedAt: at('decided_at'),
});
