import {
  pgTable,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** Registration and contact details of a party. contactPerson, address, city and postalCode are PII. */
export const acPartyDetails = pgTable('ac_party_details', {
  partyId: uuid('party_id').primaryKey(),
  registrationType: varchar('registration_type', { length: 24 }),
  contactPerson: varchar('contact_person', { length: 150 }),
  address: varchar('address', { length: 2000 }),
  city: varchar('city', { length: 100 }),
  postalCode: varchar('postal_code', { length: 16 }),
  msmeClass: varchar('msme_class', { length: 8 }),
  /** Days to pay agreed in writing; null when nothing was. */
  agreedCreditDays: smallint('agreed_credit_days'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** One change of a party's tax id (PII), append-only. The first row's previousTaxId is the value at creation. */
export const acPartyTaxIdHistory = pgTable('ac_party_tax_id_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  partyId: uuid('party_id').notNull(),
  previousTaxId: varchar('previous_tax_id', { length: 64 }),
  newTaxId: varchar('new_tax_id', { length: 64 }),
  changedBy: uuid('changed_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
