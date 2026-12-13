import {
  bigint,
  char,
  date,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { crmAccount } from './account';
import { crmContact } from './contact';
import { crmLead } from './lead';
import { crmPipeline } from './pipeline';
import { crmStage } from './stage';

export const crmDeal = pgTable('crm_deals', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: varchar('title', { length: 255 }).notNull(),
  accountId: uuid('account_id').references(() => crmAccount.id, {
    onDelete: 'set null',
  }),
  contactId: uuid('contact_id').references(() => crmContact.id, {
    onDelete: 'set null',
  }),
  pipelineId: uuid('pipeline_id')
    .notNull()
    .references(() => crmPipeline.id, { onDelete: 'restrict' }),
  stageId: uuid('stage_id')
    .notNull()
    .references(() => crmStage.id, { onDelete: 'restrict' }),
  rank: varchar('rank', { length: 64 }).notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull().default(0n),
  currency: char('currency', { length: 3 }).notNull(),
  expectedClose: date('expected_close', { mode: 'string' }),
  status: varchar('status', { length: 16 }).notNull().default('open'),
  ownerId: uuid('owner_id'),
  leadId: uuid('lead_id').references(() => crmLead.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
