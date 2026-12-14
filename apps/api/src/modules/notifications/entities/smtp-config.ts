import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const ntSmtpConfig = pgTable('nt_smtp_configs', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Always true; a unique column, so a tenant has at most one row. */
  singleton: boolean('singleton').notNull().default(true),
  host: varchar('host', { length: 255 }).notNull(),
  port: integer('port').notNull(),
  secure: boolean('secure').notNull().default(false),
  username: varchar('username', { length: 255 }),
  /** Sealed with SecretCipher; never returned by the API. */
  passwordEnc: text('password_enc'),
  fromEmail: varchar('from_email', { length: 320 }).notNull(),
  fromName: varchar('from_name', { length: 255 }),
  enabled: boolean('enabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
