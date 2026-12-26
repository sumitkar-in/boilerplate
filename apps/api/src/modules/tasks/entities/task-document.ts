import { pgTable, primaryKey, timestamp, uuid } from 'drizzle-orm/pg-core';

export const taskDocument = pgTable(
  'task_documents',
  {
    taskId: uuid('task_id').notNull(),
    documentId: uuid('document_id').notNull(),
    createdBy: uuid('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.taskId, table.documentId] })],
);
