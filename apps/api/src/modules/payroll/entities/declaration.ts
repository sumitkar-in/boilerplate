import {
  bigint,
  char,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const money = (name: string) => bigint(name, { mode: 'bigint' });

export const prDeclaration = pgTable('pr_declarations', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  taxYear: integer('fiscal_year').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  regime: varchar('regime', { length: 3 }),
  status: varchar('status', { length: 10 })
    .notNull()
    .default('draft')
    .$type<'draft' | 'submitted' | 'verified'>(),
  previousIncomeMinor: money('previous_income_minor').notNull().default(0n),
  previousTdsMinor: money('previous_tds_minor').notNull().default(0n),
  approvedPreviousIncomeMinor: money('approved_previous_income_minor'),
  approvedPreviousTdsMinor: money('approved_previous_tds_minor'),
  verifiedBy: uuid('verified_by'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const prDeclarationItem = pgTable(
  'pr_declaration_items',
  {
    declarationId: uuid('declaration_id').notNull(),
    code: varchar('code', { length: 32 }).notNull(),
    declaredMinor: money('declared_minor').notNull(),
    approvedMinor: money('approved_minor'),
    currency: char('currency', { length: 3 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.declarationId, t.code] })],
);

export const prRentPeriod = pgTable('pr_rent_periods', {
  id: uuid('id').primaryKey().defaultRandom(),
  declarationId: uuid('declaration_id').notNull(),
  fromMonth: varchar('from_month', { length: 7 }).notNull(),
  toMonth: varchar('to_month', { length: 7 }).notNull(),
  monthlyRentMinor: money('monthly_rent_minor').notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  city: varchar('city', { length: 64 }).notNull(),
  approvedRentMinor: money('approved_rent_minor'),
  landlordPan: text('landlord_pan'),
});

export const prDeclarationProof = pgTable('pr_declaration_proofs', {
  id: uuid('id').primaryKey().defaultRandom(),
  declarationId: uuid('declaration_id').notNull(),
  claim: varchar('claim', { length: 40 }).notNull(),
  documentId: uuid('document_id').notNull(),
  fileName: varchar('file_name', { length: 160 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
