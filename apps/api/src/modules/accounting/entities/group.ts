import type { CashFlowClass, StatementSection } from '@boilerplate/contracts';
import {
  integer,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const acGroup = pgTable('ac_groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  nature: varchar('nature', { length: 16 }).notNull(),
  parentId: uuid('parent_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  schedule: varchar('schedule', { length: 120 }),
  statementSection: varchar('statement_section', {
    length: 24,
  }).$type<StatementSection>(),
  templateCode: varchar('template_code', { length: 64 }),
  cashFlowClass: varchar('cash_flow_class', {
    length: 16,
  }).$type<CashFlowClass>(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
