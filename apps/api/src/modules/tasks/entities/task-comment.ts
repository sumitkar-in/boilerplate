import type { TaskReaction } from '@boilerplate/contracts';
import {
  primaryKey,
  varchar,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { task } from './task';

export const taskComment = pgTable('task_comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id')
    .notNull()
    .references(() => task.id, { onDelete: 'cascade' }),
  authorUserId: uuid('author_user_id'),
  body: text('body').notNull(),
  parentId: uuid('parent_id'),
  mentionIds: jsonb('mention_ids').notNull().default([]).$type<string[]>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const taskCommentReaction = pgTable(
  'task_comment_reactions',
  {
    commentId: uuid('comment_id').notNull(),
    userId: uuid('user_id').notNull(),
    kind: varchar('kind', { length: 16 }).notNull().$type<TaskReaction>(),
  },
  (table) => [
    primaryKey({ columns: [table.commentId, table.userId, table.kind] }),
  ],
);
