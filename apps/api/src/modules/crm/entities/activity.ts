import {
  boolean,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const crmActivity = pgTable('crm_activities', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: varchar('type', { length: 16 }).notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }),
  done: boolean('done').notNull().default(false),
  entityType: varchar('entity_type', { length: 16 }).notNull(),
  entityId: uuid('entity_id').notNull(),
  ownerId: uuid('owner_id'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
