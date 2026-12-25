import {
  date,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { ReportFrequency } from '../domain/report-schedule';
import type { ReportDefinitionDto, ReportExportDto } from '../dto/report.dto';

export const retailSavedReport = pgTable('retail_saved_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 80 }).notNull(),
  definition: jsonb('definition').$type<ReportDefinitionDto>().notNull(),
  createdBy: uuid('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const retailReportSchedule = pgTable('retail_report_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  reportId: uuid('report_id').notNull(),
  userId: uuid('user_id').notNull(),
  frequency: varchar('frequency', { length: 8 })
    .$type<ReportFrequency>()
    .notNull(),
  format: varchar('format', { length: 4 })
    .$type<ReportExportDto['format']>()
    .notNull(),
  sentTo: date('sent_to', { mode: 'string' }),
  lastError: varchar('last_error', { length: 300 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
