import { ConflictException } from '@nestjs/common';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ivItem } from './entities/item';
import { ivLot } from './entities/lot';

/**
 * The lot that carries an IMEI as either of its numbers, on any IMEI item. The number is locked until the
 * transaction ends, so two receipts of one phone cannot both miss it.
 */
export async function lotWithImei(
  tx: NodePgDatabase,
  imei: string,
  except?: string,
) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':imei:' || ${imei}))`,
  );
  const [found] = await tx
    .select({ lot: ivLot, item: ivItem.name })
    .from(ivLot)
    .innerJoin(ivItem, eq(ivItem.id, ivLot.itemId))
    .where(
      and(
        eq(ivItem.tracking, 'imei'),
        or(eq(ivLot.lotNo, imei), eq(ivLot.imei2, imei)),
        except ? ne(ivLot.id, except) : undefined,
      ),
    );
  return found;
}

/** Refuses an IMEI that some other unit already has. */
export async function assertImeiUnused(
  tx: NodePgDatabase,
  imei: string,
  except?: string,
) {
  const other = await lotWithImei(tx, imei, except);
  if (other)
    throw new ConflictException(
      `IMEI ${imei} already belongs to ${other.item}`,
    );
}
