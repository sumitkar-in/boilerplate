import {
  date,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const hrAnnouncement = pgTable('hr_announcements', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 200 }).notNull(),
  body: text('body').notNull(),
  publishOn: date('publish_on', { mode: 'string' }).notNull(),
  expireOn: date('expire_on', { mode: 'string' }),
  branchId: uuid('branch_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: stamp('created_at'),
  updatedAt: stamp('updated_at'),
});
