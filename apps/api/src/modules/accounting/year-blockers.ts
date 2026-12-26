import { and, between, count, eq, inArray, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { acPaymentBatch } from './entities/payment-batch';
import { acRecurringTemplate } from './entities/recurring';
import { acVoucherDraft } from './entities/voucher-draft';

export type YearBlockers = {
  drafts: number;
  paymentBatches: number;
  recurring: number;
};

/** Work that would post into the year and has not yet: a close waits for all of it. */
export async function yearBlockers(
  db: NodePgDatabase,
  year: { start: string; end: string },
): Promise<YearBlockers> {
  const [drafts] = await db
    .select({ n: count() })
    .from(acVoucherDraft)
    .where(
      and(
        inArray(acVoucherDraft.status, ['draft', 'submitted', 'failed']),
        between(acVoucherDraft.voucherDate, year.start, year.end),
      ),
    );
  const [batches] = await db
    .select({ n: count() })
    .from(acPaymentBatch)
    .where(
      and(
        inArray(acPaymentBatch.status, ['submitted', 'approved', 'exported']),
        between(acPaymentBatch.plannedDate, year.start, year.end),
      ),
    );
  const [recurring] = await db
    .select({ n: count() })
    .from(acRecurringTemplate)
    .where(
      and(
        eq(acRecurringTemplate.paused, false),
        lte(acRecurringTemplate.nextDate, year.end),
      ),
    );
  return {
    drafts: drafts.n,
    paymentBatches: batches.n,
    recurring: recurring.n,
  };
}

export function blockerMessage(b: YearBlockers): string | null {
  const parts = [
    b.drafts && `${b.drafts} unposted voucher drafts`,
    b.paymentBatches && `${b.paymentBatches} open payment batches`,
    b.recurring && `${b.recurring} recurring entries still due`,
  ].filter(Boolean);
  return parts.length ? `The year cannot close yet: ${parts.join(', ')}` : null;
}
