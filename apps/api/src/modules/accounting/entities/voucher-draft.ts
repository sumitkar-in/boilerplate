import type {
  DraftKind,
  NoteReason,
  VoucherDraftStatus,
} from '@boilerplate/contracts';
import {
  bigint,
  char,
  date,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** A whole document waiting to be posted; its voucher is worked out when it is. */
export type DraftDocument =
  | {
      type: 'note';
      originalVoucherId: string;
      reason: NoteReason;
      items: Array<{ itemNo: number; amountMinor: string; quantity?: string }>;
    }
  | {
      type: 'write_off';
      billId: string;
      amountMinor: string;
      expenseLedgerId: string;
    };

/** What the draft will post: the posting request without its idempotency key. Amounts are minor-unit strings. */
export interface VoucherDraftPayload {
  voucherTypeId: string;
  seriesId?: string;
  voucherDate: string;
  currency: string;
  narration?: string;
  reference?: string;
  instrumentNo?: string;
  instrumentDate?: string;
  branchId?: string;
  /** The client's key for a raised document, so a repeat returns the same draft. */
  clientKey?: string;
  /** Set for a document draft, which has no lines of its own. */
  document?: DraftDocument;
  lines: Array<{
    ledgerId: string;
    side: 'debit' | 'credit';
    minor: string;
    narration?: string;
    bill?: { billNo: string; dueDate?: string };
    costCentres?: Array<{ costCentreId: string; minor: string }>;
  }>;
}

/** Editable until posted (ADR 0128); see migrations/0036_voucher_drafts.sql for the guards. */
export const acVoucherDraft = pgTable('ac_voucher_drafts', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: varchar('kind', { length: 16 }).$type<DraftKind>().notNull(),
  status: varchar('status', { length: 16 })
    .$type<VoucherDraftStatus>()
    .notNull()
    .default('draft'),
  voucherDate: date('voucher_date', { mode: 'string' }).notNull(),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  currency: char('currency', { length: 3 }).notNull(),
  branchId: uuid('branch_id'),
  payload: jsonb('payload').$type<VoucherDraftPayload>().notNull(),
  createdBy: uuid('created_by').notNull(),
  voucherId: uuid('voucher_id'),
  approvalRequestId: uuid('approval_request_id'),
  failureReason: text('failure_reason'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
