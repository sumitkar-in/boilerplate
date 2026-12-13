import { BadRequestException } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  DEFAULT_COST_CENTRE_NATURES,
  assertAllocations,
} from './domain/cost-centre';
import { VoucherRuleError, type DraftLine } from './domain/voucher';
import { acCostCentre } from './entities/cost-centre';

/**
 * Checks every allocated line before a voucher is written: the split adds up, the ledger's nature may carry a
 * cost centre, and each centre exists and is active. A reversal copies its original, so only the sum is checked:
 * a setting or a deactivation must never block a correction.
 */
export async function assertCostCentres(
  tx: NodePgDatabase,
  draft: readonly DraftLine[],
  a: {
    natures: readonly string[] | null;
    ledgers: ReadonlyArray<{ id: string; nature: string }>;
    isReversal: boolean;
  },
): Promise<void> {
  const natures: readonly string[] = a.natures ?? DEFAULT_COST_CENTRE_NATURES;
  const natureOf = new Map(a.ledgers.map((l) => [l.id, l.nature]));
  const used = new Set<string>();
  draft.forEach((line, i) => {
    if (!line.costCentres?.length) return;
    try {
      assertAllocations(i + 1, line.minor, line.costCentres);
    } catch (e) {
      if (e instanceof VoucherRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const nature = natureOf.get(line.ledgerId)!;
    if (!a.isReversal && !natures.includes(nature)) {
      throw new BadRequestException(
        `Line ${i + 1}: an ${nature} ledger cannot carry a cost centre`,
      );
    }
    for (const c of line.costCentres) used.add(c.costCentreId);
  });
  if (used.size === 0 || a.isReversal) return;
  const centres = await tx
    .select({ id: acCostCentre.id, isActive: acCostCentre.isActive })
    .from(acCostCentre)
    .where(inArray(acCostCentre.id, [...used]));
  if (centres.length !== used.size || centres.some((c) => !c.isActive)) {
    throw new BadRequestException('A cost centre is unknown or inactive');
  }
}
