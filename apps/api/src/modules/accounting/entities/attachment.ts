import type { AttachmentSubject } from '@boilerplate/contracts';
import {
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Guarded by a trigger: see migrations/0038_add_attachment.sql. */
export const acAttachment = pgTable('ac_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  subjectType: varchar('subject_type', { length: 16 })
    .$type<AttachmentSubject>()
    .notNull(),
  subjectId: uuid('subject_id').notNull(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: varchar('storage_key', { length: 512 }).notNull(),
  uploadedBy: uuid('uploaded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
