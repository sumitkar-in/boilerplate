import {
  doublePrecision,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskKeyResult = pgTable('task_key_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').notNull(),
  title: varchar('title', { length: 200 }).notNull(),
  start: doublePrecision('start_value').notNull(),
  target: doublePrecision('target_value').notNull(),
  current: doublePrecision('current_value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
