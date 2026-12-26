import {
  boolean,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const inbox = pgTable('nt_inbox', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  eventId: uuid('event_id').notNull(),
  type: varchar('type', { length: 60 }).notNull(),
  title: varchar('title', { length: 300 }).notNull(),
  body: text('body').notNull().default(''),
  link: varchar('link', { length: 300 }).notNull(),
  shown: boolean('shown').notNull().default(true),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const preference = pgTable(
  'nt_preferences',
  {
    userId: uuid('user_id').notNull(),
    type: varchar('type', { length: 60 }).notNull(),
    channel: varchar('channel', { length: 20 }).notNull(),
    enabled: boolean('enabled').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.type, t.channel] })],
);
