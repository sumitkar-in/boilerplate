import {
  numeric,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Measures, not money: exact to four places. */
const scale = { precision: 20, scale: 4, mode: 'number' } as const;

export const taskKeyResult = pgTable('task_key_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').notNull(),
  title: varchar('title', { length: 200 }).notNull(),
  start: numeric('start_value', scale).notNull(),
  target: numeric('target_value', scale).notNull(),
  current: numeric('current_value', scale).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
