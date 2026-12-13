import { pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

export const crmNote = pgTable('crm_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  body: text('body').notNull(),
  entityType: varchar('entity_type', { length: 16 }).notNull(),
  entityId: uuid('entity_id').notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
