import type { AttachmentSubject } from '@boilerplate/contracts';
import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/** Append-only by trigger: see migrations/0039_comments.sql. */
export const acComment = pgTable('ac_comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  subjectType: varchar('subject_type', { length: 16 })
    .$type<AttachmentSubject>()
    .notNull(),
  subjectId: uuid('subject_id').notNull(),
  body: varchar('body', { length: 2000 }).notNull(),
  authorId: uuid('author_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
