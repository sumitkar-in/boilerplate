import { ConflictException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { todayUtc } from './clock';
import { acEinvoice } from './entities/einvoice';
import {
  cancellable,
  IRN_CANCEL_RULES,
  type IrnCancelData,
} from './rules/einvoice-cancel';

/**
 * An invoice whose IRN can no longer be cancelled stands on the tax portal for good, so the books correct it with
 * a credit note. Within the window it can be reversed; it stays listed until the IRN is cancelled too.
 */
export async function assertIrnCancellable(
  db: Pick<NodePgDatabase, 'select'>,
  voucherId: string,
) {
  const [sent] = await db
    .select({ issuedAt: acEinvoice.updatedAt })
    .from(acEinvoice)
    .where(
      and(
        eq(acEinvoice.voucherId, voucherId),
        eq(acEinvoice.docType, 'einvoice'),
        eq(acEinvoice.status, 'generated'),
      ),
    );
  if (!sent) return;
  const { windowHours } = IRN_CANCEL_RULES.resolve<IrnCancelData>(
    'accounting.einvoice.cancel',
    todayUtc(),
  ).data;
  if (!cancellable(sent.issuedAt, windowHours))
    throw new ConflictException(
      `Its IRN was issued over ${windowHours} hours ago and cannot be cancelled: raise a credit note instead`,
    );
}
