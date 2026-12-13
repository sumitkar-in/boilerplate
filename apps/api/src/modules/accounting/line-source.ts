import { inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { withDescendants } from './domain/cost-centre';
import { acCostCentre, acLineCostCentre } from './entities/cost-centre';
import { acVoucherLine } from './entities/voucher';

/**
 * The voucher lines a report reads. With `costCentreId` each line carries only the part allocated to that centre
 * or one beneath it, on its own debit or credit side, and unallocated lines are left out. Without it, the lines
 * as posted (Postgres flattens the subquery, so it costs nothing).
 */
export async function lineSource(db: NodePgDatabase, costCentreId?: string) {
  const columns = {
    voucherId: acVoucherLine.voucherId,
    lineNo: acVoucherLine.lineNo,
    ledgerId: acVoucherLine.ledgerId,
    narration: acVoucherLine.narration,
  };
  if (!costCentreId) {
    return db
      .select({
        ...columns,
        debitMinor: sql<bigint>`${acVoucherLine.debitMinor}`
          .mapWith(acVoucherLine.debitMinor)
          .as('debit_minor'),
        creditMinor: sql<bigint>`${acVoucherLine.creditMinor}`
          .mapWith(acVoucherLine.creditMinor)
          .as('credit_minor'),
      })
      .from(acVoucherLine)
      .as('src');
  }
  const centres = await db
    .select({ id: acCostCentre.id, parentId: acCostCentre.parentId })
    .from(acCostCentre);
  const share = db
    .select({
      voucherId: acLineCostCentre.voucherId,
      lineNo: acLineCostCentre.lineNo,
      amount: sql<string>`sum(${acLineCostCentre.amountMinor})`.as('amount'),
    })
    .from(acLineCostCentre)
    .where(
      inArray(
        acLineCostCentre.costCentreId,
        withDescendants(costCentreId, centres),
      ),
    )
    .groupBy(acLineCostCentre.voucherId, acLineCostCentre.lineNo)
    .as('share');
  return db
    .select({
      ...columns,
      debitMinor:
        sql<bigint>`case when ${acVoucherLine.debitMinor} > 0 then ${share.amount} else 0 end`
          .mapWith(acVoucherLine.debitMinor)
          .as('debit_minor'),
      creditMinor:
        sql<bigint>`case when ${acVoucherLine.creditMinor} > 0 then ${share.amount} else 0 end`
          .mapWith(acVoucherLine.creditMinor)
          .as('credit_minor'),
    })
    .from(acVoucherLine)
    .innerJoin(
      share,
      sql`${share.voucherId} = ${acVoucherLine.voucherId} and ${share.lineNo} = ${acVoucherLine.lineNo}`,
    )
    .as('src');
}
