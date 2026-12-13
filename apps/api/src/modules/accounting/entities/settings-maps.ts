import { pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { acGroup } from './group';
import { acLedger } from './ledger';

/** Per party kind: the control group its own ledger goes under, and how that ledger's code is built. */
export const acPartySettings = pgTable('ac_party_settings', {
  kind: varchar('kind', { length: 16 }).primaryKey(),
  controlGroupId: uuid('control_group_id')
    .notNull()
    .references(() => acGroup.id),
  codeTemplate: varchar('code_template', { length: 32 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Which ledger plays each system role (round-off, suspense, ...). Code asks for a role, never a code string. */
export const acSystemLedger = pgTable('ac_system_ledgers', {
  role: varchar('role', { length: 32 }).primaryKey(),
  ledgerId: uuid('ledger_id')
    .notNull()
    .references(() => acLedger.id),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
