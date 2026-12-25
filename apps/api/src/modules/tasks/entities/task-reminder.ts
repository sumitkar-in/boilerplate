import { pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

export const taskReminder = pgTable('task_reminders', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id').notNull(),
  userId: uuid('user_id').notNull(),
  remindAt: timestamp('remind_at', { withTimezone: true }).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
});
