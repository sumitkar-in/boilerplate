import { BadRequestException } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { todayUtc } from './clock';
import { backdateRefusal } from './domain/backdating';
import { acSettings } from './entities/voucher';

/** For vouchers a person enters. Postings by other modules, reversals and openings are not limited. */
export async function assertNotBackdated(
  db: Pick<NodePgDatabase, 'select'>,
  voucherDate: string,
) {
  const [row] = await db
    .select({ days: acSettings.backdateDays })
    .from(acSettings);
  const refusal = backdateRefusal(voucherDate, todayUtc(), row?.days);
  if (refusal) throw new BadRequestException(refusal);
}
