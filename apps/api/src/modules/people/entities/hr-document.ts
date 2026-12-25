import {
  boolean,
  date,
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { HrDocumentCategory } from '@boilerplate/contracts';

export const hrDocument = pgTable('hr_employee_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  category: varchar('category', { length: 16 })
    .notNull()
    .$type<HrDocumentCategory>(),
  title: varchar('title', { length: 255 }).notNull(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  mimeType: varchar('mime_type', { length: 64 }).notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageKey: varchar('storage_key', { length: 512 }).notNull(),
  expiresOn: date('expires_on', { mode: 'string' }),
  uploadedBy: uuid('uploaded_by').notNull(),
  sharedWithEmployee: boolean('shared_with_employee').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
