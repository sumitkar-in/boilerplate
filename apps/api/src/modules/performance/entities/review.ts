import {
  boolean,
  date,
  numeric,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type {
  AssessorKind,
  Competency,
  Rating,
  RatingLevel,
  ReviewCadence,
  ReviewStatus,
} from '@boilerplate/contracts';

const at = (name: string) => timestamp(name, { withTimezone: true });

export const pfRatingLevel = pgTable('pf_rating_levels', {
  score: integer('score').primaryKey(),
  label: varchar('label', { length: 64 }).notNull(),
});

export const pfCompetency = pgTable('pf_competencies', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 96 }).notNull(),
  active: boolean('active').notNull().default(true),
});

export const pfCycle = pgTable('pf_cycles', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  cadence: varchar('cadence', { length: 16 }).notNull().$type<ReviewCadence>(),
  periodFrom: date('period_from').notNull(),
  periodTo: date('period_to').notNull(),
  // Copied when the cycle opens, so later changes do not alter reviews under way.
  scale: jsonb('scale').notNull().$type<RatingLevel[]>(),
  competencies: jsonb('competencies').notNull().$type<Competency[]>(),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const pfReview = pgTable('pf_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  cycleId: uuid('cycle_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  managerId: uuid('manager_id'),
  status: varchar('status', { length: 16 })
    .notNull()
    .default('open')
    .$type<ReviewStatus>(),
  finalScore: numeric('final_score', { mode: 'number' }),
  releasedAt: at('released_at'),
  createdAt: at('created_at').notNull().defaultNow(),
});

export const pfAssessment = pgTable('pf_assessments', {
  id: uuid('id').primaryKey().defaultRandom(),
  reviewId: uuid('review_id').notNull(),
  assessorId: uuid('assessor_id').notNull(),
  kind: varchar('kind', { length: 16 }).notNull().$type<AssessorKind>(),
  ratings: jsonb('ratings').notNull().default([]).$type<Rating[]>(),
  comment: varchar('comment', { length: 4000 }).notNull().default(''),
  submittedAt: at('submitted_at'),
});
