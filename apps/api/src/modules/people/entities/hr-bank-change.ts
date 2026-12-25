import { jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/** Each kind as it will be written to hr_identifiers: sealed value and blind index. */
export type ProposedBank = Record<string, { value: string; valueHash: string }>;

export const hrBankChange = pgTable('hr_bank_changes', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  proposed: jsonb('proposed').$type<ProposedBank>().notNull(),
  status: varchar('status', { length: 12 }).notNull().default('pending'),
  requestedBy: uuid('requested_by'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
