import { jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import type { ReportDefinitionDto } from '../dto/report.dto';

export const retailSavedReport = pgTable('retail_saved_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 80 }).notNull(),
  definition: jsonb('definition').$type<ReportDefinitionDto>().notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
