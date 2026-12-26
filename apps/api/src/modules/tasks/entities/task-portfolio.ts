import {
  pgTable,
  primaryKey,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const taskPortfolio = pgTable('task_portfolios', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 120 }).notNull(),
  description: varchar('description', { length: 500 }).notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const taskPortfolioProject = pgTable(
  'task_portfolio_projects',
  {
    portfolioId: uuid('portfolio_id').notNull(),
    projectId: uuid('project_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.portfolioId, table.projectId] })],
);
